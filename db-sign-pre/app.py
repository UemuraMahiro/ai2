from flask import Flask, jsonify, request, abort, send_from_directory
import hmac as _hmac
import hashlib
import secrets
import base64
import time
import os
import json
from scripts.atomic_write import atomic_write, file_lock

# Do not use Flask's automatic static handler (avoid root conflicts).
# Serve files from `mock/` via explicit routes so paths like `/css/...` work.
app = Flask(__name__)
DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
ORDERS_FILE = os.path.join(DATA_DIR, 'orders.json')
IDEMP_FILE = os.path.join(DATA_DIR, 'idempotency.json')
STORE_FILE = os.path.join(DATA_DIR, 'store.json')

os.makedirs(DATA_DIR, exist_ok=True)

def _read_store(path=STORE_FILE):
    if not os.path.exists(path):
        return {'orders': [], 'idempotency': []}
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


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

    # HMAC key
    key = _ensure_audit_key()
    # compute hmac over canonical JSON (without hmac field)
    body = json.dumps(payload, ensure_ascii=False, sort_keys=True).encode('utf-8')
    hm = _hmac.new(key, body, hashlib.sha256).hexdigest()
    payload['hmac'] = hm

    fname = f'audit_{int(time.time()*1000)}_{secrets.token_hex(6)}.json'
    path = os.path.join(logs_dir, fname)
    atomic_write(path, json.dumps(payload, ensure_ascii=False, indent=2).encode('utf-8'))
    return path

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


@app.route('/<path:filename>')
def mock_static(filename):
    mock_dir = os.path.join(os.path.dirname(__file__), 'mock')
    return send_from_directory(mock_dir, filename)


@app.route('/api/orders/<order_id>/undo', methods=['POST'])
def undo_order(order_id):
    # Record an undo request for the given order id. This is a server-side
    # compensation request record; it does not attempt to reverse external
    # side-effects in this prototype.
    body = request.get_json() or {}
    reason = body.get('reason', 'user_request')
    requested_by = body.get('requestedBy', 'unknown')

    # Validate existence
    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        orders = store.get('orders', [])
        found = None
        for o in orders:
            if o.get('orderId') == order_id:
                found = o
                break
        if not found:
            abort(404, 'order not found')

        # Append an undo request to the orders as a compensating entry
        undo_entry = {
            'orderId': f'undo-{order_id}-{int(time.time())}',
            'targetOrder': order_id,
            'requestedBy': requested_by,
            'reason': reason,
            'status': 'UNDO_REQUESTED',
            'createdAt': time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime())
        }
        orders.append(undo_entry)
        store['orders'] = orders
        atomic_write(STORE_FILE, json.dumps(store, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)

    # Write audit log for the undo request
    _write_audit({'action': 'undo_requested', 'orderId': order_id, 'requestedBy': requested_by, 'reason': reason})

    return jsonify({'status': 'undo_recorded', 'undoId': undo_entry['orderId']}), 201

if __name__ == '__main__':
    # When run directly, serve the mock UI on the same origin
    app.run(port=5000)
