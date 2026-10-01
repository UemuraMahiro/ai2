from flask import Flask, jsonify, request, abort, send_from_directory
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

if __name__ == '__main__':
    # When run directly, serve the mock UI on the same origin
    app.run(port=5000)
