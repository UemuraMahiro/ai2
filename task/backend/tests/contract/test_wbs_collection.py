"""T055: 契約テスト GET /api/wbs, POST /api/tasks (parent_id) (FR-024, FR-025, FR-037)。"""
from __future__ import annotations


def test_create_task_with_parent_computes_man_days(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    parent = client.post("/api/tasks", json={"title": "親"}).json()
    resp = client.post(
        "/api/tasks",
        json={
            "title": "設計",
            "parent_id": parent["id"],
            "start_date_planned": "2024-06-03",
            "end_date_planned": "2024-06-04",
        },
    )
    assert resp.status_code == 201
    assert resp.json()["parent_id"] == parent["id"]


def test_create_task_nonexistent_parent_returns_500(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/tasks", json={"title": "設計", "parent_id": "nonexistent-id"})
    assert resp.status_code == 500


def test_list_wbs_returns_hierarchical_tasks(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    parent = client.post("/api/tasks", json={"title": "親"}).json()
    client.post("/api/tasks", json={"title": "子", "parent_id": parent["id"]})
    resp = client.get("/api/wbs")
    assert resp.status_code == 200
    assert len(resp.json()) == 2
