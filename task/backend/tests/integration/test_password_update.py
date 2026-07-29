"""T052: 統合テスト（パスワード更新→旧パスワードログイン失敗→新パスワードログイン成功）(SC-006)。"""
from __future__ import annotations


def test_password_update_flow(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})

    resp = client.put(
        "/api/auth/password",
        json={"current_password": "password123", "new_password": "newpassword456"},
    )
    assert resp.status_code == 204

    # 旧パスワードでのログインは失敗する
    old_login = client.post(
        "/api/auth/login", json={"username": "alice123", "password": "password123"}
    )
    assert old_login.status_code == 401

    # 新パスワードでのログインは成功する
    new_login = client.post(
        "/api/auth/login", json={"username": "alice123", "password": "newpassword456"}
    )
    assert new_login.status_code == 200


def test_password_update_invalidates_all_sessions(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    client.put(
        "/api/auth/password",
        json={"current_password": "password123", "new_password": "newpassword456"},
    )
    # パスワード更新後、既存セッションでの操作は拒否される (FR-019)
    resp = client.get("/api/tasks")
    assert resp.status_code == 401
