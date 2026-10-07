import os
import sys
# Ensure repository root is on sys.path so 'from app import app' works
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import app

def fetch(path):
    with app.test_client() as c:
        r = c.get(path)
        print(path, '->', r.status_code)
        print(r.data.decode('utf-8', errors='replace')[:800])

if __name__ == '__main__':
    fetch('/')
    fetch('/frontend/app/')
    fetch('/frontend/app/index.html')
    fetch('/nonexistent')
    fetch('/index.html')
