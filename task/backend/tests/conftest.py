"""backend/tests 共通フィクスチャ。

各テスト実行前に data/*.json を空状態にリセットし、テスト間の状態汚染を防ぐ。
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

_INITIAL_STATE = {
    "users.json": {"users": []},
    "tasks.json": {"tasks": []},
    "calendar_settings.json": {"settings": []},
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


def signup_and_get_client(client: TestClient, username: str = "alice123", password: str = "password123"):
    resp = client.post("/api/auth/signup", json={"username": username, "password": password})
    assert resp.status_code == 201, resp.text
    return resp
