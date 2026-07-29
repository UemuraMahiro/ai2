"""T018: 契約テスト POST /api/auth/signup。"""
from __future__ import annotations


def test_signup_success_returns_201_and_user(client):
    resp = client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    assert resp.status_code == 201
    body = resp.json()
    assert body["username"] == "alice123"
    assert "id" in body
    assert "password_hash" not in body
    assert "session_id" in resp.cookies


def test_signup_duplicate_username_returns_409(client):
    client.post("/api/auth/signup", json={"username": "bob123", "password": "password123"})
    resp = client.post("/api/auth/signup", json={"username": "bob123", "password": "password456"})
    assert resp.status_code == 409


def test_signup_invalid_username_returns_422(client):
    resp = client.post("/api/auth/signup", json={"username": "ab", "password": "password123"})
    assert resp.status_code == 422


def test_signup_short_password_returns_422(client):
    resp = client.post("/api/auth/signup", json={"username": "carol123", "password": "short"})
    assert resp.status_code == 422
