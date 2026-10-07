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
            if isinstance(created, (int, float)):
                age_hours = (now - float(created)) / 3600.0
            else:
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
    store['idempotency'] = keep
    save_json(STORE, store)
    if IDEMP.exists():
        save_json(IDEMP, keep)

    print(f'Archived {len(expired)} entries to {archive_file}')


if __name__ == '__main__':
    main()
