"""T056: 契約テスト PUT/DELETE /api/tasks/{taskId}（WBS 階層としての parent_id 更新・再帰削除）。"""
from __future__ import annotations


def test_update_task_parent_id_success(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    parent = client.post("/api/tasks", json={"title": "親"}).json()
    child = client.post("/api/tasks", json={"title": "子"}).json()
    resp = client.put(f"/api/tasks/{child['id']}", json={"title": "子", "parent_id": parent["id"]})
    assert resp.status_code == 200
    assert resp.json()["parent_id"] == parent["id"]


def test_update_task_nonexistent_parent_returns_500(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "タスクA"}).json()
    resp = client.put(
        f"/api/tasks/{task['id']}", json={"title": "タスクA", "parent_id": "nonexistent-id"}
    )
    assert resp.status_code == 500


def test_delete_task_success(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "タスクA"}).json()
    resp = client.delete(f"/api/tasks/{task['id']}")
    assert resp.status_code == 204


def test_delete_task_recursive_removes_children(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    parent = client.post("/api/tasks", json={"title": "親"}).json()
    child = client.post(
        "/api/tasks", json={"title": "子", "parent_id": parent["id"]}
    ).json()
    client.delete(f"/api/tasks/{parent['id']}")
    resp = client.get("/api/wbs")
    ids = [t["id"] for t in resp.json()]
    assert parent["id"] not in ids
    assert child["id"] not in ids

