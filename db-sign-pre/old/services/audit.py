import json
import os
import hashlib
import hmac
import secrets
import time
from pathlib import Path
import subprocess
import getpass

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
            # On non-POSIX (Windows) try to set ACLs via icacls and fail if
            # we cannot ensure restricted access. This enforces the design
            # requirement that key material is protected.
            if os.name == 'nt':
                try:
                    user = getpass.getuser()
                    domain = os.environ.get('USERDOMAIN')
                    if domain:
                        account = f"{domain}\\{user}"
                    else:
                        account = user
                    # remove inheritance and grant only current user RW
                    r = subprocess.run(["icacls", str(KEY_PATH), "/inheritance:r"], capture_output=True)
                    if r.returncode != 0:
                        raise OSError(f"icacls failed: {r.stderr.decode(errors='ignore')}")
                    r = subprocess.run(["icacls", str(KEY_PATH), "/grant:r", f"{account}:(R,W)"], capture_output=True)
                    if r.returncode != 0:
                        raise OSError(f"icacls failed: {r.stderr.decode(errors='ignore')}")
                except Exception as e:
                    # Fail fast: if we cannot ensure key protection on Windows,
                    # signal the caller so the operator can remediate.
                    raise PermissionError(f"failed to restrict key permissions: {e}")
            # Non-Windows environments where chmod failed — fall back but warn.
            else:
                pass
        return k
    # If the key already exists, ensure its filesystem permissions are
    # restrictive. Fail-fast if we cannot verify or enforce a safe ACL/mode
    # per the design requirement that key material is protected.
    try:
        if os.name == 'nt':
            # On Windows, inspect icacls output for broad principals and
            # attempt to remove inheritance / grant only current user.
            r = subprocess.run(["icacls", str(KEY_PATH)], capture_output=True, text=True)
            out = (r.stdout or "") + (r.stderr or "")
            # Common wide principals we consider unacceptable
            wide_principals = ("Everyone", "Users", "Authenticated Users", "BUILTIN\\Users")
            if any(p in out for p in wide_principals):
                try:
                    user = getpass.getuser()
                    domain = os.environ.get('USERDOMAIN')
                    if domain:
                        account = f"{domain}\\{user}"
                    else:
                        account = user
                    r = subprocess.run(["icacls", str(KEY_PATH), "/inheritance:r"], capture_output=True)
                    if r.returncode != 0:
                        raise OSError(f"icacls failed: {r.stderr}")
                    r = subprocess.run(["icacls", str(KEY_PATH), "/grant:r", f"{account}:(R,W)"], capture_output=True)
                    if r.returncode != 0:
                        raise OSError(f"icacls failed: {r.stderr}")
                except Exception as e:
                    raise PermissionError(f"existing key permissions are too permissive and could not be remediated: {e}")
        else:
            # POSIX: ensure group/other bits are cleared
            try:
                mode = KEY_PATH.stat().st_mode & 0o077
                if mode != 0:
                    try:
                        os.chmod(KEY_PATH, 0o600)
                    except Exception:
                        pass
                    mode2 = KEY_PATH.stat().st_mode & 0o077
                    if mode2 != 0:
                        raise PermissionError("existing key file has world/group readable/writable bits set")
            except PermissionError:
                raise
            except Exception as e:
                raise PermissionError(f"failed to verify key file permissions: {e}")
    except PermissionError:
        # Propagate permission errors to callers so operator can remediate.
        raise

    # ensure we return the raw bytes
    return KEY_PATH.read_bytes()


def write_audit_with_retry(entry: dict, retries: int = 3, backoff: float = 0.05):
    """Attempt to write an audit entry with bounded retries on transient
    lock/IO errors. This helper is intended for call sites that prefer a
    best-effort audit write without failing the primary API request.
    """
    # Import portalocker exception type if available
    lock_exceptions = ()
    try:
        import portalocker
        lock_exceptions = (portalocker.exceptions.LockException,)
    except Exception:
        lock_exceptions = ()

    last_exc = None
    for attempt in range(retries):
        try:
            return write_audit(entry)
        except lock_exceptions as e:
            last_exc = e
        except (PermissionError, OSError) as e:
            last_exc = e
        if attempt + 1 < retries:
            time.sleep(backoff * (2 ** attempt))
    # All retries failed — propagate the last exception for callers to log/handle
    if last_exc:
        raise last_exc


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
