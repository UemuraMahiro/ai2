"""T030: 契約テスト GET/PUT/DELETE /api/tasks/{taskId} (FR-020, FR-022)。"""
from __future__ import annotations


def _create_task(client, title="タスクA"):
    return client.post("/api/tasks", json={"title": title}).json()


def test_get_task_success(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = _create_task(client)
    resp = client.get(f"/api/tasks/{task['id']}")
    assert resp.status_code == 200
    assert resp.json()["id"] == task["id"]


def test_get_nonexistent_task_returns_500_internal_error(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.get("/api/tasks/nonexistent-id")
    assert resp.status_code == 500
    assert resp.json()["code"] == "INTERNAL_ERROR"


def test_get_other_users_task_returns_403(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = _create_task(client)
    client.post("/api/auth/logout")
    client.post("/api/auth/signup", json={"username": "bob456", "password": "password123"})
    resp = client.get(f"/api/tasks/{task['id']}")
    assert resp.status_code == 403


def test_put_task_success(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = _create_task(client)
    resp = client.put(f"/api/tasks/{task['id']}", json={"title": "更新後タスク"})
    assert resp.status_code == 200
    assert resp.json()["title"] == "更新後タスク"


def test_put_task_invalid_date_range_returns_422(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = _create_task(client)
    resp = client.put(
        f"/api/tasks/{task['id']}",
        json={
            "title": "タスク",
            "start_date_planned": "2026-08-01",
            "end_date_planned": "2026-07-01",
        },
    )
    assert resp.status_code == 422


def test_delete_task_success(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = _create_task(client)
    resp = client.delete(f"/api/tasks/{task['id']}")
    assert resp.status_code == 204
    assert client.get(f"/api/tasks/{task['id']}").status_code == 500
