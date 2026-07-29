"""T021: 統合テスト（signup→login→別セッションから再ログイン→旧セッション操作拒否）(SC-004, FR-004)。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from src.main import app


def test_later_login_invalidates_previous_session_end_to_end():
    client_a = TestClient(app)
    client_b = TestClient(app)

    client_a.post("/api/auth/signup", json={"username": "dave123", "password": "password123"})

    # 別端末（client_b）から再ログイン (FR-004 後発ログイン優先)
    resp = client_b.post("/api/auth/login", json={"username": "dave123", "password": "password123"})
    assert resp.status_code == 200

    # 旧セッション（client_a）での操作は拒否される
    resp_old = client_a.get("/api/tasks")
    assert resp_old.status_code == 401

    # 新セッション（client_b）は有効
    resp_new = client_b.get("/api/tasks")
    assert resp_new.status_code == 200
