from flask import Flask, jsonify, request, abort, send_from_directory
import logging
import hmac as _hmac
import hashlib
import secrets
import base64
import time
import os
import json
from scripts.atomic_write import atomic_write, file_lock, HAS_PORTALOCKER
from services import store as store_svc
from services import audit as audit_svc
import logging

# Do not use Flask's automatic static handler (avoid root conflicts).
# Serve files from `mock/` via explicit routes so paths like `/css/...` work.
app = Flask(__name__)
logging.basicConfig(level=logging.INFO)
DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
ORDERS_FILE = os.path.join(DATA_DIR, 'orders.json')
IDEMP_FILE = os.path.join(DATA_DIR, 'idempotency.json')
STORE_FILE = os.path.join(DATA_DIR, 'store.json')

os.makedirs(DATA_DIR, exist_ok=True)

# Startup safety: require portalocker for cross-process locking by default.
# Allow unsafe override only with explicit env var to prevent accidental
# deployment without proper locking (design requirement).
if not HAS_PORTALOCKER and os.environ.get('DB_SIGN_PRE_ALLOW_UNSAFE_LOCKS', '') != '1':
    logging.critical('portalocker not available; refusing to start without explicit override')
    raise RuntimeError('portalocker is required for safe multi-process operation; set DB_SIGN_PRE_ALLOW_UNSAFE_LOCKS=1 to override (unsafe)')

def _read_store(path=STORE_FILE):
    return store_svc.read_store(path)


@app.before_request
def _log_request():
    logging.info('REQ %s %s', request.method, request.path)


@app.errorhandler(404)
def _handle_404(err):
    # Provide diagnostic JSON for easier local debugging
    routes = sorted([r.rule for r in app.url_map.iter_rules()])
    return jsonify({
        'error': 'not_found',
        'path': request.path,
        'method': request.method,
        'available_routes': routes
    }), 404


def _ensure_audit_key(key_path=None):
    keys_dir = os.path.join(os.path.dirname(__file__), 'data', 'keys')
    os.makedirs(keys_dir, exist_ok=True)
    if key_path is None:
        key_path = os.path.join(keys_dir, 'audit_hmac.key')
    if not os.path.exists(key_path):
        # generate a new 32-byte key
        k = secrets.token_bytes(32)
        with open(key_path, 'wb') as f:
            f.write(k)
        return k
    with open(key_path, 'rb') as f:
        return f.read()


def _write_audit(entry):
    # entry: dict payload to record. This function adds prevHash and hmac, writes
    # atomically into data/logs/<ns>.json
    logs_dir = os.path.join(os.path.dirname(__file__), 'data', 'logs')
    os.makedirs(logs_dir, exist_ok=True)
    # compute prevHash as sha256 of last file content if any
    last_hash = ''
    files = sorted([p for p in os.listdir(logs_dir) if p.endswith('.json')])
    if files:
        last = os.path.join(logs_dir, files[-1])
        try:
            with open(last, 'rb') as f:
                last_hash = hashlib.sha256(f.read()).hexdigest()
        except Exception:
            last_hash = ''

    payload = dict(entry)
    payload['prevHash'] = last_hash
    payload['ts'] = time.time()

    # Delegate to services.audit which centralizes locking and key handling
    # Use the retrying helper so API handlers don't fail the request when
    # transient lock/IO errors occur.
    try:
        return audit_svc.write_audit_with_retry(payload, retries=3, backoff=0.05)
    except Exception as e:
        logging.error('audit write failed after retries: %s', e)
        # Return None to indicate audit not recorded; callers may proceed.
        return None

@app.route('/api/orders', methods=['POST'])
def create_order():
    body = request.get_json()
    if not body:
        abort(400, 'invalid json')
    # Basic input validation per design: required fields and type checks
    idempotency = body.get('idempotencyKey')
    requested_by = body.get('requestedBy')
    if not isinstance(idempotency, str) or not idempotency.strip():
        abort(400, 'invalid idempotencyKey')
    if not isinstance(requested_by, str) or not requested_by.strip():
        abort(400, 'invalid requestedBy')
    # Cap maximum payload size to avoid excessive writes
    payload_size = len(json.dumps(body, ensure_ascii=False).encode('utf-8'))
    if payload_size > 256 * 1024:  # 256KB limit for prototype
        abort(400, 'payload too large')

    # Read-modify-write under lock
    # Use a single canonical store file to maintain transactional semantics.
    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        idemps = store.get('idempotency', [])
        for e in idemps:
            if e.get('idempotencyKey') == idempotency and e.get('requestedBy') == requested_by:
                return jsonify({'status': 'accepted', 'orderId': e.get('orderId')}), 202

        # create new order in canonical store
        orders = store.get('orders', [])
        order_id = f"order-{len(orders)+1}"
        orders.append({'orderId': order_id, 'payload': body})
        idemps.append({'idempotencyKey': idempotency, 'requestedBy': requested_by, 'orderId': order_id, 'status': 'COMPLETED'})
        store['orders'] = orders
        store['idempotency'] = idemps

        # Atomically update canonical store first
        atomic_write(STORE_FILE, json.dumps(store, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)

        # Derive and update legacy per-file views for compatibility. The canonical
        # store is the source of truth; these derived files may lag but do not
        # affect correctness when callers consult the store.
        try:
            atomic_write(ORDERS_FILE, json.dumps(orders, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)
            atomic_write(IDEMP_FILE, json.dumps(idemps, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)
        except Exception:
            # If derived view update fails, log but keep canonical store as authoritative.
            pass

    return jsonify({'status': 'created', 'orderId': order_id}), 201

@app.route('/api/orders', methods=['GET'])
def list_orders():
    store = _read_store(STORE_FILE)
    return jsonify(store.get('orders', []))


# Serve index at root to ensure http://127.0.0.1:5000/ returns the mock UI
@app.route('/')
def index():
    mock_dir = os.path.join(os.path.dirname(__file__), 'mock')
    return send_from_directory(mock_dir, 'index.html')


# Serve frontend app static files under /frontend/app/
@app.route('/frontend/app/')
@app.route('/frontend/app/<path:filename>')
def frontend_app_static(filename='index.html'):
    app_dir = os.path.join(os.path.dirname(__file__), 'frontend', 'app')
    return send_from_directory(app_dir, filename)
