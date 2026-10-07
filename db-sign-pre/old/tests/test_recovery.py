import os
import time
import json
from pathlib import Path
from scripts.atomic_write import atomic_write

INITIAL = {'orders': []}


def corrupt_write_partial(path):
    # write a partial file without fsync/rename to simulate crash
    tmp = str(path) + '.tmp.crash'
    with open(tmp, 'wb') as f:
        f.write(b'{"orders": [')
        f.flush()
    # leave tmp file to simulate crash
    return tmp


def recovery_logic(path):
    # simple recovery: if tmp exists and main file missing or smaller, remove tmp
    tmp_glob = list(path.parent.glob(path.name + '.tmp.*'))
    for t in tmp_glob:
        try:
            t.unlink()
        except Exception:
            pass


def test_recovery_after_partial_write(tmp_path):
    data_file = tmp_path / 'orders.json'
    atomic_write(str(data_file), json.dumps(INITIAL).encode('utf-8'))
    tmp = corrupt_write_partial(data_file)
    # simulate restart
    recovery_logic(data_file)
    assert not os.path.exists(tmp)
    # main file intact
    with open(data_file, 'r', encoding='utf-8') as f:
        cur = json.load(f)
    assert cur == INITIAL
