"""backend/tests 共通フィクスチャ。

各テスト実行前後にdata/*.jsonをリセットし、テスト間の状態汚染を防ぐ。
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# backend/ をルートとして src をインポート可能にする
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.main import app  # noqa: E402
from src.storage.json_store import JsonStore  # noqa: E402

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

_INITIAL_STATE: dict[str, list[dict]] = {
    "equipment.json": [],
    "lending_records.json": [],
    "categories.json": [
        {"id": "cat-pc", "name": "PC"},
        {"id": "cat-monitor", "name": "モニター"},
        {"id": "cat-phone", "name": "携帯電話"},
    ],
    "employees.json": [
        {"employee_number": "E0001", "name": "山田太郎"},
        {"employee_number": "E0002", "name": "佐藤花子"},
    ],
}


@pytest.fixture(autouse=True)
def reset_data_files():
    for filename, initial in _INITIAL_STATE.items():
        JsonStore(DATA_DIR / filename).write(initial)
    yield
    for filename, initial in _INITIAL_STATE.items():
        JsonStore(DATA_DIR / filename).write(initial)


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


ADMIN_HEADERS = {"X-User-Role": "admin"}
DEPT_MANAGER_HEADERS = {"X-User-Role": "dept_manager"}
