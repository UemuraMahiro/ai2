"""T020: 契約テスト POST /api/auth/logout。"""
from __future__ import annotations


def test_logout_success_returns_204(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/auth/logout")
    assert resp.status_code == 204


def test_logout_without_session_returns_401(client):
    resp = client.post("/api/auth/logout")
    assert resp.status_code == 401


def test_logout_then_access_protected_endpoint_returns_401(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    client.post("/api/auth/logout")
    resp = client.get("/api/tasks")
    assert resp.status_code == 401
