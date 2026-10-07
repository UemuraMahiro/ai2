import os
import sys
import json
import time
import uuid
import random
import argparse
import traceback
from importlib import util

import portalocker

# load atomic_write from scripts/atomic_write.py reliably
_here = os.path.dirname(__file__)
_atomic_path = os.path.join(_here, 'atomic_write.py')
spec = util.spec_from_file_location('atomic_write_module', _atomic_path)
atomic_mod = util.module_from_spec(spec)
spec.loader.exec_module(atomic_mod)
atomic_write = atomic_mod.atomic_write
file_lock = atomic_mod.file_lock


def safe_read_json(path):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return []


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--target', default='data/orders.json')
    p.add_argument('--iterations', type=int, default=200)
    p.add_argument('--delay', type=float, default=0.0)
    p.add_argument('--log', default=None)
    p.add_argument('--lock-timeout', type=float, default=5.0)
    p.add_argument('--max-attempts', type=int, default=100)
    args = p.parse_args()

    os.makedirs(os.path.dirname(args.target), exist_ok=True)
    log_f = open(args.log, 'w', encoding='utf-8') if args.log else sys.stderr

    pid = os.getpid()
    try:
        for i in range(args.iterations):
            entry = {
                'order_id': str(uuid.uuid4()),
                'pid': pid,
                'seq': i,
                'ts': time.time()
            }
            for attempt in range(args.max_attempts):
                try:
                    if os.path.basename(args.target) == 'store.json':
                        with file_lock(args.target, lock_timeout=args.lock_timeout):
                            store = atomic_mod._read_store(args.target)
                            if store is None:
                                store = {'orders': [], 'idempotency': []}
                            store['orders'].append(entry)
                            data = json.dumps(store, ensure_ascii=False, indent=None).encode('utf-8')
                            atomic_write(args.target, data, use_lock=False)
                    else:
                        with file_lock(args.target, lock_timeout=args.lock_timeout):
                            current = safe_read_json(args.target)
                            if current is None:
                                current = []
                            current.append(entry)
                            data = json.dumps(current, ensure_ascii=False, indent=None).encode('utf-8')
                            atomic_write(args.target, data, use_lock=False)
                    print(f"pid={pid} seq={i} wrote", file=log_f)
                    log_f.flush()
                    break
                except portalocker.exceptions.LockException as e:
                    print(f"pid={pid} seq={i} attempt={attempt} error: {e}", file=log_f)
                    log_f.flush()
                    if attempt == args.max_attempts - 1:
                        raise
                    time.sleep(min(0.05 * (1.5 ** min(attempt, 8)), 1.0) + random.random() * 0.05)
                except Exception:
                    traceback.print_exc(file=log_f)
                    log_f.flush()
                    raise
            if args.delay:
                time.sleep(args.delay)
    finally:
        if args.log:
            log_f.close()


if __name__ == '__main__':
    main()
