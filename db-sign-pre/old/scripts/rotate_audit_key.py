#!/usr/bin/env python3
import os
import sys
import argparse
import hmac
import hashlib
from pathlib import Path

KEY_DIR = Path(__file__).resolve().parent.parent / 'data' / 'keys'
KEY_DIR.mkdir(parents=True, exist_ok=True)
CURRENT = KEY_DIR / 'audit_hmac.key'
NEW = KEY_DIR / 'audit_hmac.key.new'


def generate_key(path: Path):
    k = os.urandom(32)
    with open(path, 'wb') as f:
        f.write(k)
    print(f'generated {path}')


def verify_key(path: Path):
    if not path.exists():
        print('key missing', file=sys.stderr)
        return 2
    if path.stat().st_size < 16:
        print('key too small', file=sys.stderr)
        return 3
    print('key ok')
    return 0


def promote_key(new: Path, cur: Path):
    if not new.exists():
        print('no new key to promote', file=sys.stderr)
        return 2
    bak = cur.with_suffix(cur.suffix + f'.bak')
    if cur.exists():
        cur.replace(bak)
    new.replace(cur)
    print(f'promoted {new} -> {cur}, backup {bak}')
    return 0


def disable_key(cur: Path):
    if cur.exists():
        cur.replace(cur.with_suffix(cur.suffix + '.disabled'))
        print('disabled current key')
        return 0
    print('no current key to disable')
    return 1


def rollback(cur: Path, bak: Path):
    if bak.exists():
        if cur.exists():
            cur.unlink()
        bak.replace(cur)
        print('rollback done')
        return 0
    print('no backup to rollback')
    return 2


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--generate', action='store_true')
    p.add_argument('--verify', action='store_true')
    p.add_argument('--promote', action='store_true')
    p.add_argument('--stage', choices=['disable'], help='quick stage ops')
    p.add_argument('--rollback', action='store_true')
    args = p.parse_args()

    if args.stage == 'disable':
        sys.exit(disable_key(CURRENT))
    if args.generate:
        generate_key(NEW)
        if args.verify:
            sys.exit(verify_key(NEW))
        sys.exit(0)
    if args.promote:
        sys.exit(promote_key(NEW, CURRENT))
    if args.rollback:
        bak = CURRENT.with_suffix(CURRENT.suffix + '.bak')
        sys.exit(rollback(CURRENT, bak))


if __name__ == '__main__':
    main()
