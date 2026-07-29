"""T019: 契約テスト POST /api/auth/login (FR-003, FR-004)。"""
from __future__ import annotations


def test_login_success_returns_200(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/auth/login", json={"username": "alice123", "password": "password123"})
    assert resp.status_code == 200
    assert resp.json()["username"] == "alice123"
    assert "session_id" in resp.cookies


def test_login_wrong_password_returns_401(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/auth/login", json={"username": "alice123", "password": "wrongpass"})
    assert resp.status_code == 401


def test_login_unknown_username_returns_401(client):
    resp = client.post("/api/auth/login", json={"username": "nouser999", "password": "password123"})
    assert resp.status_code == 401
