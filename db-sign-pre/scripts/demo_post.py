#!/usr/bin/env python3
"""Simple demo script to POST /api/orders and check idempotency/store.json"""
import json
import sys
import urllib.request
import urllib.error
import uuid
import time
from pathlib import Path

BASE = 'http://127.0.0.1:5000'

def post_order(idempotency, requested_by='demo-user'):
    url = BASE + '/api/orders'
    body = {'idempotencyKey': idempotency, 'requestedBy': requested_by, 'payload': {'items': [1,2,3]}}
    data = json.dumps(body).encode('utf-8')
    req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.getcode(), json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.load(e)
        except Exception:
            return e.code, {'error': str(e)}
    except Exception as e:
        return None, {'error': str(e)}

def read_store():
    p = Path(__file__).resolve().parents[1] / 'data' / 'store.json'
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding='utf-8'))
    except Exception as e:
        return {'error': str(e)}

def main():
    # single create
    key = str(uuid.uuid4())
    print('Posting new order with idempotency:', key)
    code, body = post_order(key)
    print('Response:', code, body)
    time.sleep(0.5)

    # repeat same idempotency
    print('Posting duplicate order with same idempotency')
    code2, body2 = post_order(key)
    print('Response:', code2, body2)

    # different idempotency
    k2 = str(uuid.uuid4())
    print('Posting another order with idempotency:', k2)
    code3, body3 = post_order(k2)
    print('Response:', code3, body3)

    print('\nReading data/store.json:')
    s = read_store()
    print(json.dumps(s, indent=2, ensure_ascii=False))

if __name__ == '__main__':
    main()
