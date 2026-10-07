import json
import urllib.request
import time

url = 'http://127.0.0.1:5000/api/orders'

def post_order(k, r):
    data = {'idempotencyKey': k, 'requestedBy': r}
    req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req, timeout=10) as resp:
        print('POST', resp.status, resp.read().decode())

if __name__ == '__main__':
    # wait a moment for server
    time.sleep(1)
    post_order('k1', 'u1')
    post_order('k1', 'u1')
    with urllib.request.urlopen(url, timeout=10) as resp:
        print('GET', resp.status, resp.read().decode())
