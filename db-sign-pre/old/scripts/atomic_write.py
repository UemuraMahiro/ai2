import os
import math
import uuid
import threading
import time
from contextlib import contextmanager, nullcontext

try:
    import portalocker
    HAS_PORTALOCKER = True
except Exception:
    HAS_PORTALOCKER = False

# In-process fallback lock to protect concurrent threads on platforms
# where file locks may not serialize atomic rename operations (notably Windows).
_INPROCESS_LOCK = threading.Lock()


def _fsync_dir(dirpath: str):
    try:
        dirfd = os.open(dirpath, os.O_RDONLY)
        try:
            os.fsync(dirfd)
        finally:
            os.close(dirfd)
    except Exception:
        pass


@contextmanager
def file_lock(path: str, *, lock_timeout: float = 5.0):
    dirpath = os.path.abspath(os.path.dirname(path)) or '.'
    basename = os.path.basename(path)
    lock_handle = None
    acquired_inprocess = False
    try:
        if HAS_PORTALOCKER:
            lockfile_path = os.path.join(dirpath, f".{basename}.lock")
            lock_handle = portalocker.Lock(lockfile_path, mode='a+', timeout=lock_timeout)
            lock_handle.acquire()
        else:
            acquired = _INPROCESS_LOCK.acquire(timeout=lock_timeout)
            if not acquired:
                raise RuntimeError("could not acquire any lock for file_lock")
            acquired_inprocess = True
        yield
    finally:
        if lock_handle:
            try:
                lock_handle.release()
            except Exception:
                pass
        if acquired_inprocess:
            try:
                _INPROCESS_LOCK.release()
            except Exception:
                pass


def atomic_write(path: str, data: bytes, *, use_lock: bool = True, retry_count: int = 10,
                 initial_backoff: float = 0.05, backoff_factor: float = 1.5,
                 max_backoff: float = 1.0, lock_timeout: float = 5.0):
    if not isinstance(path, (str, os.PathLike)):
        raise TypeError("path must be a string or os.PathLike")
    path = os.fspath(path)
    if not isinstance(path, str) or not path:
        raise ValueError("path must be a non-empty string path")
    if not isinstance(data, bytes):
        raise TypeError("data must be bytes")
    if not isinstance(use_lock, bool):
        raise TypeError("use_lock must be a bool")
    if not isinstance(retry_count, int) or isinstance(retry_count, bool) or retry_count < 1:
        raise ValueError("retry_count must be a positive integer")
    for name, value in (
        ("initial_backoff", initial_backoff),
        ("backoff_factor", backoff_factor),
        ("max_backoff", max_backoff),
        ("lock_timeout", lock_timeout),
    ):
        if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value) or value < 0:
            raise ValueError(f"{name} must be a non-negative number")
    if backoff_factor == 0:
        raise ValueError("backoff_factor must be greater than zero")

    dirpath = os.path.abspath(os.path.dirname(path)) or '.'
    basename = os.path.basename(path)
    tmp_name = f".{basename}.tmp.{uuid.uuid4().hex}"
    tmp_path = os.path.join(dirpath, tmp_name)

    try:
        with (file_lock(path, lock_timeout=lock_timeout) if use_lock else nullcontext()):
            with open(tmp_path, 'wb') as f:
                f.write(data)
                f.flush()
                try:
                    os.fsync(f.fileno())
                except Exception:
                    pass

            for attempt in range(retry_count):
                try:
                    os.replace(tmp_path, path)
                    break
                except (PermissionError, OSError):
                    if attempt + 1 == retry_count:
                        raise
                    sleep_for = min(initial_backoff * (backoff_factor ** attempt), max_backoff)
                    time.sleep(sleep_for)

            _fsync_dir(dirpath)
    finally:
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except OSError:
            pass
