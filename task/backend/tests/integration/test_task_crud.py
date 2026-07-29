"""T033/T084: 統合テスト（タスクCRUD全体・所有者分離・進捗表示）(FR-007, FR-013, FR-020, FR-022, FR-033)。"""
from __future__ import annotations


def test_full_task_crud_lifecycle(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})

    created = client.post("/api/tasks", json={"title": "設計書作成"}).json()
    task_id = created["id"]

    got = client.get(f"/api/tasks/{task_id}").json()
    assert got["title"] == "設計書作成"

    updated = client.put(f"/api/tasks/{task_id}", json={"title": "設計書レビュー"}).json()
    assert updated["title"] == "設計書レビュー"

    del_resp = client.delete(f"/api/tasks/{task_id}")
    assert del_resp.status_code == 204
    assert client.get(f"/api/tasks/{task_id}").status_code == 500


def test_owner_isolation_between_users(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "Aliceのタスク"}).json()
    client.post("/api/auth/logout")

    client.post("/api/auth/signup", json={"username": "bob456", "password": "password123"})
    resp = client.get("/api/tasks")
    assert resp.json() == []
    assert client.get(f"/api/tasks/{task['id']}").status_code == 403


def test_end_date_actual_input_marks_task_completed(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post(
        "/api/tasks", json={"title": "タスク", "end_date_actual": "2026-07-01"}
    ).json()
    assert task["completed"] is True


def test_checkbox_completion_does_not_overwrite_existing_end_date_actual(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post(
        "/api/tasks", json={"title": "タスク", "end_date_actual": "2026-07-01"}
    ).json()
    resp = client.patch(f"/api/tasks/{task['id']}/completion", json={"completed": True})
    assert resp.json()["end_date_actual"] == "2026-07-01"


def test_task_response_includes_progress_display_field(client):
    """T084: 一覧・取得レスポンスに progress_display フィールドが正しく含まれる (FR-013)。"""
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post(
        "/api/tasks",
        json={
            "title": "タスク",
            "end_date_planned": "2026-07-10",
            "end_date_actual": "2026-07-13",
        },
    ).json()

    got = client.get(f"/api/tasks/{task['id']}").json()
    assert got["progress_display"] == {"label": "3日遅れ", "color": "red"}

    listed = client.get("/api/tasks").json()
    assert listed[0]["progress_display"] == {"label": "3日遅れ", "color": "red"}


def test_progress_display_none_when_not_completed(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    task = client.post("/api/tasks", json={"title": "タスク"}).json()
    got = client.get(f"/api/tasks/{task['id']}").json()
    assert got["progress_display"] is None
