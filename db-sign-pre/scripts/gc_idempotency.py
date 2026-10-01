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
