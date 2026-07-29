"""T029: 契約テスト GET/POST /api/tasks (FR-021)。"""
from __future__ import annotations


def test_create_task_returns_201_with_unique_id(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/tasks", json={"title": "タスクA"})
    assert resp.status_code == 201
    body = resp.json()
    assert "id" in body and body["id"]
    assert body["priority"] == "medium"
    assert body["completed"] is False


def test_create_task_blank_title_returns_422(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.post("/api/tasks", json={"title": ""})
    assert resp.status_code == 422


def test_create_task_unauthenticated_returns_401(client):
    resp = client.post("/api/tasks", json={"title": "タスクA"})
    assert resp.status_code == 401


def test_list_tasks_returns_only_own_tasks(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    client.post("/api/tasks", json={"title": "タスクA"})
    client.post("/api/tasks", json={"title": "タスクB"})
    resp = client.get("/api/tasks")
    assert resp.status_code == 200
    assert len(resp.json()) == 2


def test_created_tasks_have_unique_ids(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    id1 = client.post("/api/tasks", json={"title": "タスクA"}).json()["id"]
    id2 = client.post("/api/tasks", json={"title": "タスクB"}).json()["id"]
    assert id1 != id2
