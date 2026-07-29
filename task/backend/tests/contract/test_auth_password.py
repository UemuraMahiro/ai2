"""T051: 契約テスト PUT /api/auth/password (FR-018, FR-019)。"""
from __future__ import annotations


def test_update_password_success_returns_204(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.put(
        "/api/auth/password",
        json={"current_password": "password123", "new_password": "newpassword456"},
    )
    assert resp.status_code == 204


def test_update_password_wrong_current_returns_401(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.put(
        "/api/auth/password",
        json={"current_password": "wrongpass", "new_password": "newpassword456"},
    )
    assert resp.status_code == 401


def test_update_password_too_short_new_password_returns_422(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.put(
        "/api/auth/password",
        json={"current_password": "password123", "new_password": "short"},
    )
    assert resp.status_code == 422
