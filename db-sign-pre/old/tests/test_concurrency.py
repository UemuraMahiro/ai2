import threading
import time
import json
import threading
from pathlib import Path

import portalocker

from scripts.atomic_write import atomic_write, file_lock

INITIAL = []
_THREAD_LOCK = threading.Lock()


def read_json(path):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return None


def worker(path, i, n_iter=100):
    for j in range(n_iter):
        # Guard the whole read-modify-write cycle with a single lock to
        # avoid lost updates (two threads reading the same state and only
        # one write "winning"). Under heavy contention, acquiring the lock
        # can time out (file_lock raises rather than silently falling back
        # to a weaker lock) — retry the whole cycle in that case.
        for attempt in range(20):
            try:
                with _THREAD_LOCK:
                    with file_lock(str(path), lock_timeout=5.0):
                        cur = read_json(path)
                        if cur is None:
                            cur = []
                        cur.append({'id': f"t{i}-{j}", 'ts': time.time()})
                        data = json.dumps(cur, ensure_ascii=False).encode('utf-8')
                        atomic_write(str(path), data, use_lock=False)
                break
            except portalocker.exceptions.LockException:
                if attempt == 19:
                    raise
                time.sleep(0.05)


def test_concurrent_writes(tmp_path):
    data_path = tmp_path / 'orders.json'
    atomic_write(str(data_path), json.dumps(INITIAL).encode('utf-8'))

    threads = []
    n_threads = 10
    for i in range(n_threads):
        t = threading.Thread(target=worker, args=(data_path, i, 200))
        t.start()
        threads.append(t)

    for t in threads:
        t.join()

    # validate
    final = read_json(data_path)
    assert final is not None
    # final is top-level array of orders
    total = len(final)
    assert total == n_threads * 200
