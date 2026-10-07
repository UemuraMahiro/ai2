import tempfile
import threading
import time
import json
import hashlib
import hmac
from pathlib import Path
import sys

proj_root = Path(__file__).resolve().parent.parent
if str(proj_root) not in sys.path:
    sys.path.insert(0, str(proj_root))

import services.audit as audit


def run_smoke(n_threads=4, n_iter=50):
    tmp = Path(tempfile.mkdtemp())
    logs = tmp / 'logs'
    keys = tmp / 'keys'
    logs.mkdir()
    keys.mkdir()
    audit.LOGS_DIR = logs
    audit.KEYS_DIR = keys
    audit.KEY_PATH = keys / 'audit_hmac.key'

    def worker(i):
        for j in range(n_iter):
            for attempt in range(20):
                try:
                    audit.write_audit({'msg': f'{i}-{j}'})
                    break
                except Exception as e:
                    retriable = False
                    try:
                        import portalocker
                        if isinstance(e, portalocker.exceptions.LockException):
                            retriable = True
                    except Exception:
                        pass
                    if isinstance(e, (PermissionError, OSError)):
                        retriable = True
                    if not retriable:
                        raise
                    if attempt == 19:
                        raise
                    time.sleep(0.01)

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(n_threads)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    files = sorted([p for p in logs.iterdir() if p.suffix == '.json'])
    print('wrote', len(files), 'entries')

    key = audit.KEY_PATH.read_bytes()
    prev = None
    for idx, f in enumerate(files):
        raw = f.read_bytes()
        payload = json.loads(raw.decode('utf-8'))
        stated = payload.pop('hmac')
        body = json.dumps(payload, ensure_ascii=False, sort_keys=True).encode('utf-8')
        expected = hmac.new(key, body, hashlib.sha256).hexdigest()
        if expected != stated:
            raise SystemExit('hmac mismatch')
        if idx > 0:
            if payload.get('prevHash') != hashlib.sha256(prev).hexdigest():
                raise SystemExit('prevHash mismatch')
        prev = raw

    artifacts = Path(__file__).resolve().parent.parent / 'artifacts' / 'tests'
    artifacts.mkdir(parents=True, exist_ok=True)
    summary = {
        'tmp_dir': str(tmp),
        'written': len(files),
        'threads': n_threads,
        'per_thread': n_iter,
    }
    summary_path = artifacts / 'smoke_audit_summary.json'
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print('smoke OK; summary written to', summary_path)


if __name__ == '__main__':
    run_smoke()
