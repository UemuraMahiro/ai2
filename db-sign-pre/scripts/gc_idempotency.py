#!/usr/bin/env python3
"""Garbage-collect idempotency entries older than retention hours.

This script moves expired idempotency entries to data/archive/idempotency-<ts>.json
and removes them from the canonical `data/store.json` and `data/idempotency.json`.
"""
import json
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
STORE = DATA / 'store.json'
IDEMP = DATA / 'idempotency.json'
ARCHIVE_DIR = DATA / 'archive'
ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)

# retention in hours (per design)
RETENTION_HOURS = 324


def load_json(p):
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding='utf-8'))


def save_json(p, obj):
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding='utf-8')


def main():
    now = time.time()
    store = load_json(STORE) or {'orders': [], 'idempotency': []}
    idemps = store.get('idempotency', [])
    keep = []
    expired = []
    for e in idemps:
        created = e.get('createdAt') or e.get('ts') or e.get('created')
        if created is None:
            keep.append(e)
            continue
        try:
            # assume created is epoch float or ISO string
            if isinstance(created, (int, float)):
                age_hours = (now - float(created)) / 3600.0
            else:
                # fallback: keep
                age_hours = 0
        except Exception:
            age_hours = 0
        if age_hours >= RETENTION_HOURS:
            expired.append(e)
        else:
            keep.append(e)

    if not expired:
        print('No expired idempotency entries found')
        return

    ts = int(time.time())
    archive_file = ARCHIVE_DIR / f'idempotency-archived-{ts}.json'
    save_json(archive_file, expired)
    # update store
    store['idempotency'] = keep
    save_json(STORE, store)
    # update derived file if exists
    if IDEMP.exists():
        save_json(IDEMP, keep)

    print(f'Archived {len(expired)} entries to {archive_file}')


if __name__ == '__main__':
    main()
#!/usr/bin/env python3
"""Archive expired idempotency keys without masking read or write failures."""

import json
import os
import time
from pathlib import Path

from scripts.atomic_write import atomic_write, file_lock

DATA = Path(__file__).resolve().parent.parent / 'data' / 'idempotency.json'
ARCHIVE = Path(__file__).resolve().parent.parent / 'data' / 'archive'
RETENTION_HOURS = int(os.environ.get('IDEMP_RETENTION_HOURS', '324'))


def load(path=DATA):
    try:
        with open(path, 'r', encoding='utf-8') as stream:
            document = json.load(stream)
    except FileNotFoundError:
        return {'keys': []}

    if not isinstance(document, dict) or not isinstance(document.get('keys'), list):
        raise ValueError(f'invalid idempotency store format: {path}')
    return document


def run(path=DATA, archive_dir=ARCHIVE, retention_hours=RETENTION_HOURS):
    if not isinstance(retention_hours, (int, float)) or isinstance(retention_hours, bool) or retention_hours < 0:
        raise ValueError('retention_hours must be a non-negative number')

    path = Path(path)
    archive_dir = Path(archive_dir)
    now = time.time()
    archive_dir.mkdir(parents=True, exist_ok=True)

    with file_lock(str(path)):
        document = load(path)
        keep = []
        removed = []
        for entry in document['keys']:
            if not isinstance(entry, dict) or 'ts' not in entry:
                raise ValueError(f'invalid idempotency entry in {path}: {entry!r}')
            if now - entry['ts'] < retention_hours * 3600:
                keep.append(entry)
            else:
                removed.append(entry)

        if removed:
            archive_path = archive_dir / f'removed_{time.time_ns()}.json'
            archive_data = json.dumps(removed, ensure_ascii=False).encode('utf-8')
            atomic_write(str(archive_path), archive_data)

        updated = json.dumps({'keys': keep}, ensure_ascii=False).encode('utf-8')
        atomic_write(str(path), updated, use_lock=False)

    print(f'removed: {len(removed)}')
    return len(removed)


if __name__ == '__main__':
    run()
