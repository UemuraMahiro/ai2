from flask import Flask, jsonify, request, abort, send_from_directory
import logging
import hmac as _hmac
import hashlib
import secrets
import base64
import time
import os
import json
from scripts.atomic_write import atomic_write, file_lock
from services import store as store_svc
from services import audit as audit_svc

# Do not use Flask's automatic static handler (avoid root conflicts).
# Serve files from `mock/` via explicit routes so paths like `/css/...` work.
app = Flask(__name__)
logging.basicConfig(level=logging.INFO)
DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
ORDERS_FILE = os.path.join(DATA_DIR, 'orders.json')
IDEMP_FILE = os.path.join(DATA_DIR, 'idempotency.json')
STORE_FILE = os.path.join(DATA_DIR, 'store.json')

os.makedirs(DATA_DIR, exist_ok=True)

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
    return audit_svc.write_audit(payload)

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


@app.route('/_debug_files')
def _debug_files():
    base = os.path.dirname(__file__)
    app_dir = os.path.join(base, 'frontend', 'app')
    mock_dir = os.path.join(base, 'frontend', 'mock')
    res = {
        'cwd': os.getcwd(),
        'app_exists': os.path.exists(app_dir),
        'app_list': [] ,
        'mock_exists': os.path.exists(mock_dir),
        'mock_list': []
    }
    try:
        if res['app_exists']:
            res['app_list'] = sorted(os.listdir(app_dir))
    except Exception as e:
        res['app_list_err'] = str(e)
    try:
        if res['mock_exists']:
            res['mock_list'] = sorted(os.listdir(mock_dir))
    except Exception as e:
        res['mock_list_err'] = str(e)
    return jsonify(res)


@app.route('/debug-files')
def debug_files_alias():
    # Alias endpoint: some clients/tools may handle underscores oddly.
    base = os.path.dirname(__file__)
    app_dir = os.path.join(base, 'frontend', 'app')
    mock_dir = os.path.join(base, 'frontend', 'mock')
    res = {
        'cwd': os.getcwd(),
        'app_exists': os.path.exists(app_dir),
        'app_list': sorted(os.listdir(app_dir)) if os.path.exists(app_dir) else [],
        'mock_exists': os.path.exists(mock_dir),
        'mock_list': sorted(os.listdir(mock_dir)) if os.path.exists(mock_dir) else []
    }
    return jsonify(res)


@app.route('/__debug_files__')
def debug_files_double():
    base = os.path.dirname(__file__)
    app_dir = os.path.join(base, 'frontend', 'app')
    mock_dir = os.path.join(base, 'frontend', 'mock')
    res = {
        'cwd': os.getcwd(),
        'app_exists': os.path.exists(app_dir),
        'app_list': sorted(os.listdir(app_dir)) if os.path.exists(app_dir) else [],
        'mock_exists': os.path.exists(mock_dir),
        'mock_list': sorted(os.listdir(mock_dir)) if os.path.exists(mock_dir) else []
    }
    return jsonify(res)


@app.route('/health')
def health_check():
    return jsonify({'status': 'ok'})


def mock_static(filename):
    # serve moved mock under frontend/mock
    mock_dir = os.path.join(os.path.dirname(__file__), 'frontend', 'mock')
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
    audit_svc.write_audit({'action': 'undo_requested', 'orderId': order_id, 'requestedBy': requested_by, 'reason': reason})

    return jsonify({'status': 'undo_recorded', 'undoId': undo_entry['orderId']}), 201


@app.route('/api/sims', methods=['GET'])
def list_sims():
    store = _read_store(STORE_FILE)
    sims = store.get('sims', [])
    return jsonify(sims)


def _change_sim_status(sim_id, new_status, requested_by='system'):
    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        sims = store.get('sims', [])
        target = None
        for s in sims:
            if s.get('id') == sim_id:
                target = s
                break
        if not target:
            abort(404, 'sim not found')
        target['status'] = new_status
        # append an order representing the request
        orders = store.get('orders', [])
        order_id = f"order-{len(orders)+1}"
        orders.append({'orderId': order_id, 'payload': {'type': f'SIM_{new_status.upper()}', 'simId': sim_id, 'requestedBy': requested_by}})
        store['orders'] = orders
        store['sims'] = sims
        store_svc.write_store(store)

    audit_svc.write_audit({'action': 'sim_status_change', 'simId': sim_id, 'newStatus': new_status, 'requestedBy': requested_by})
    return order_id


@app.route('/api/sims/<sim_id>/suspend', methods=['POST'])
def suspend_sim(sim_id):
    body = request.get_json() or {}
    requested_by = body.get('requestedBy', 'unknown')
    order_id = _change_sim_status(sim_id, 'suspended', requested_by=requested_by)
    return jsonify({'status': 'accepted', 'orderId': order_id}), 202


@app.route('/api/sims/<sim_id>/resume', methods=['POST'])
def resume_sim(sim_id):
    body = request.get_json() or {}
    requested_by = body.get('requestedBy', 'unknown')
    order_id = _change_sim_status(sim_id, 'active', requested_by=requested_by)
    return jsonify({'status': 'accepted', 'orderId': order_id}), 202


@app.route('/api/groups', methods=['GET'])
def list_groups():
    store = _read_store(STORE_FILE)
    groups = store.get('groups', [])
    return jsonify(groups)


@app.route('/api/groups', methods=['POST'])
def create_group():
    body = request.get_json() or {}
    name = body.get('name')
    plan = body.get('plan')
    if not isinstance(name, str) or not name.strip():
        abort(400, 'invalid name')

    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        groups = store.get('groups', [])
        gid = f'group-{len(groups)+1}'
        g = {'id': gid, 'name': name, 'plan': plan}
        groups.append(g)
        store['groups'] = groups
        store_svc.write_store(store)

    audit_svc.write_audit({'action': 'group_created', 'groupId': gid, 'name': name, 'plan': plan})
    return jsonify({'groupId': gid}), 201


@app.route('/api/groups/<group_id>', methods=['PUT'])
def update_group(group_id):
    body = request.get_json() or {}
    name = body.get('name')
    plan = body.get('plan')
    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        groups = store.get('groups', [])
        target = next((g for g in groups if g.get('id') == group_id), None)
        if not target:
            abort(404, 'group not found')
        if isinstance(name, str) and name.strip():
            target['name'] = name
        if plan is not None:
            target['plan'] = plan
        store['groups'] = groups
        store_svc.write_store(store)

    audit_svc.write_audit({'action': 'group_updated', 'groupId': group_id, 'name': target.get('name'), 'plan': target.get('plan')})
    return jsonify({'status': 'updated'})


@app.route('/api/groups/<group_id>', methods=['DELETE'])
def delete_group(group_id):
    with file_lock(STORE_FILE, lock_timeout=5.0):
        store = _read_store(STORE_FILE)
        groups = store.get('groups', [])
        new_groups = [g for g in groups if g.get('id') != group_id]
        if len(new_groups) == len(groups):
            abort(404, 'group not found')
        # clear group association from sims
        sims = store.get('sims', [])
        for s in sims:
            if s.get('groupId') == group_id:
                s['groupId'] = None
        store['groups'] = new_groups
        store['sims'] = sims
        store_svc.write_store(store)

    audit_svc.write_audit({'action': 'group_deleted', 'groupId': group_id})
    return jsonify({'status': 'deleted'})

if __name__ == '__main__':
    # When run directly, serve the mock UI on the same origin
    # register catch-all mock static route last so it doesn't shadow API routes
    app.add_url_rule('/<path:filename>', 'mock_static', mock_static)
    app.run(port=5000)
