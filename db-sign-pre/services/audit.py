import json
import os
import hashlib
import hmac
import secrets
import time
from pathlib import Path

from scripts.atomic_write import atomic_write, file_lock

ROOT = Path(__file__).resolve().parent.parent
LOGS_DIR = ROOT / 'data' / 'logs'
KEYS_DIR = ROOT / 'data' / 'keys'
KEY_PATH = KEYS_DIR / 'audit_hmac.key'

os.makedirs(LOGS_DIR, exist_ok=True)
os.makedirs(KEYS_DIR, exist_ok=True)


def _ensure_key():
    if not KEY_PATH.exists():
        k = secrets.token_bytes(32)
        with KEY_PATH.open('wb') as f:
            f.write(k)
        # Try to restrict file permissions where possible
        try:
            os.chmod(KEY_PATH, 0o600)
        except Exception:
            # On Windows or restricted environments, chmod may fail — ignore
            pass
        return k
    # ensure we return the raw bytes
    return KEY_PATH.read_bytes()


def write_audit(entry: dict) -> str:
    key = _ensure_key()
    # Protect read-modify-write of the audit chain with a file lock to
    # ensure prevHash is computed consistently under concurrency.
    # Use a stable lock basename so the resulting lockfile is predictable
    lock_path = LOGS_DIR / 'audit_chain'
    with file_lock(str(lock_path), lock_timeout=5.0):
        # compute prevHash from last file
        files = sorted([p for p in LOGS_DIR.iterdir() if p.suffix == '.json'])
        prev_hash = ''
        if files:
            try:
                prev_hash = hashlib.sha256(files[-1].read_bytes()).hexdigest()
            except Exception:
                prev_hash = ''

        payload = dict(entry)
        payload['prevHash'] = prev_hash
        payload['ts'] = time.time()
        body = json.dumps(payload, ensure_ascii=False, sort_keys=True).encode('utf-8')
        hm = hmac.new(key, body, hashlib.sha256).hexdigest()
        payload['hmac'] = hm

        fname = f'audit_{int(time.time()*1000)}_{secrets.token_hex(6)}.json'
        path = LOGS_DIR / fname
        # atomic_write is used without an internal lock because we already
        # hold the cross-process lock for the whole RMW cycle.
        atomic_write(str(path), json.dumps(payload, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)
        return str(path)
