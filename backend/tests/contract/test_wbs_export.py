"""T057: 契約テスト GET /api/wbs/export (FR-026)。"""
from __future__ import annotations


def test_export_wbs_returns_xlsx(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    client.post("/api/tasks", json={"title": "設計"})
    resp = client.get("/api/wbs/export")
    assert resp.status_code == 200
    assert (
        resp.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert len(resp.content) > 0


def test_export_wbs_empty_returns_xlsx(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.get("/api/wbs/export")
    assert resp.status_code == 200
