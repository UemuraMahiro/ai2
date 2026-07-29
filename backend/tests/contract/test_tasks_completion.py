"""T031: 契約テスト PATCH /api/tasks/{taskId}/completion (FR-007, FR-033)。"""
from __future__ import annotations


def test_complete_task_sets_end_date_actual_to_today(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "タスクA"}).json()
    resp = client.patch(f"/api/tasks/{task['id']}/completion", json={"completed": True})
    assert resp.status_code == 200
    body = resp.json()
    assert body["completed"] is True
    assert body["end_date_actual"] is not None


def test_complete_task_does_not_overwrite_existing_end_date_actual(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post(
        "/api/tasks", json={"title": "タスクA", "end_date_actual": "2026-01-01"}
    ).json()
    resp = client.patch(f"/api/tasks/{task['id']}/completion", json={"completed": True})
    assert resp.status_code == 200
    assert resp.json()["end_date_actual"] == "2026-01-01"


def test_uncomplete_task(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "タスクA"}).json()
    client.patch(f"/api/tasks/{task['id']}/completion", json={"completed": True})
    resp = client.patch(f"/api/tasks/{task['id']}/completion", json={"completed": False})
    assert resp.status_code == 200
    assert resp.json()["completed"] is False


def test_completion_nonexistent_task_returns_500(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.patch("/api/tasks/nonexistent-id/completion", json={"completed": True})
    assert resp.status_code == 500
