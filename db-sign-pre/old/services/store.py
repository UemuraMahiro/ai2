import json
import os
from pathlib import Path

from scripts.atomic_write import atomic_write, file_lock

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / 'data'
STORE_FILE = DATA_DIR / 'store.json'
ORDERS_FILE = DATA_DIR / 'orders.json'
IDEMP_FILE = DATA_DIR / 'idempotency.json'

os.makedirs(DATA_DIR, exist_ok=True)


def read_store(path: str | Path | None = None) -> dict:
    p = Path(path) if path else STORE_FILE
    if not p.exists():
        return {'orders': [], 'idempotency': []}
    with p.open('r', encoding='utf-8') as f:
        return json.load(f)


def write_store(store: dict, path: str | Path | None = None) -> None:
    p = Path(path) if path else STORE_FILE
    atomic_write(str(p), json.dumps(store, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)

    # update derived views for compatibility; failures here should not
    # invalidate the canonical store
    try:
        orders = store.get('orders', [])
        atomic_write(str(ORDERS_FILE), json.dumps(orders, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)
        idemps = store.get('idempotency', [])
        atomic_write(str(IDEMP_FILE), json.dumps(idemps, ensure_ascii=False, indent=2).encode('utf-8'), use_lock=False)
    except Exception:
        # best-effort only
        pass
