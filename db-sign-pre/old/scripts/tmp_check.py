import urllib.request
import sys
url = 'http://127.0.0.1:5000/frontend/app/'
try:
    r = urllib.request.urlopen(url, timeout=5)
    print('STATUS', r.getcode())
    print(r.read(800).decode('utf-8', errors='replace'))
except Exception as e:
    print('ERROR', type(e).__name__, e)
    sys.exit(2)
