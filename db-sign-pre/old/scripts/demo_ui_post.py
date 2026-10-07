import json
import urllib.request
import urllib.error

API = 'http://127.0.0.1:5000/api/orders'

def post_order(idem, by, typ, target):
    payload = {'idempotencyKey': idem, 'requestedBy': by, 'type': typ, 'target': target}
    data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    req = urllib.request.Request(API, data=data, headers={'Content-Type':'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = resp.read().decode('utf-8')
            print(f'POST {idem} -> {resp.status} {body}')
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8')
        print(f'POST {idem} -> {e.code} {body}')
    except Exception as e:
        print('POST error', e)

def get_orders():
    try:
        with urllib.request.urlopen('http://127.0.0.1:5000/api/orders', timeout=10) as resp:
            body = resp.read().decode('utf-8')
            print('GET /api/orders ->', resp.status)
            print(body)
    except Exception as e:
        print('GET error', e)

if __name__ == '__main__':
    idem = f'demo-{int(__import__("time").time())}'
    print('Posting new order (should create)')
    post_order(idem, 'demo-user', '休止申込', 'SIM-001')
    print('\nPosting same idempotency (should be accepted/202)')
    post_order(idem, 'demo-user', '休止申込', 'SIM-001')
    print('\nFetching order list')
    get_orders()
