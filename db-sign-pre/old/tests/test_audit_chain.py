import threading
import json
import hashlib
import hmac
import time
from pathlib import Path

import services.audit as audit


def test_audit_chain_concurrent_writes(tmp_path):
    # Redirect audit directories to a temporary location for the test
    logs_dir = tmp_path / 'logs'
    keys_dir = tmp_path / 'keys'
    logs_dir.mkdir()
    keys_dir.mkdir()

    audit.LOGS_DIR = logs_dir
    audit.KEYS_DIR = keys_dir
    audit.KEY_PATH = keys_dir / 'audit_hmac.key'

    # Run multiple threads writing audit entries concurrently
    n_threads = 8
    n_iter = 80

    def worker(i):
        for j in range(n_iter):
            # write_audit uses a file_lock which may raise when portalocker
            # cannot acquire the underlying lock under heavy contention.
            # Retry the whole write a bounded number of times.
            for attempt in range(20):
                try:
                    audit.write_audit({'msg': f'{i}-{j}'})
                    break
                except Exception as e:
                    # Retry only on lock/permission related transient errors.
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

    files = sorted([p for p in logs_dir.iterdir() if p.suffix == '.json'])
    assert len(files) == n_threads * n_iter

    key = audit.KEY_PATH.read_bytes()

    prev_bytes = None
    for idx, f in enumerate(files):
        raw = f.read_bytes()
        payload = json.loads(raw.decode('utf-8'))
        assert 'hmac' in payload
        stated_hmac = payload.pop('hmac')

        body = json.dumps(payload, ensure_ascii=False, sort_keys=True).encode('utf-8')
        expected = hmac.new(key, body, hashlib.sha256).hexdigest()
        assert expected == stated_hmac

        if idx == 0:
            assert payload.get('prevHash', '') == ''
        else:
            assert payload.get('prevHash') == hashlib.sha256(prev_bytes).hexdigest()

        prev_bytes = raw
