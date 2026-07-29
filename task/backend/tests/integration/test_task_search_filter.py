"""T046: 統合テスト（優先度ソート・キーワード検索・ID検索・フィルタ・複合条件）(FR-012, 014〜017)。"""
from __future__ import annotations


def _setup_tasks(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    client.post("/api/tasks", json={"title": "買い物リスト作成", "priority": "low"})
    client.post("/api/tasks", json={"title": "資料作成", "priority": "high"})
    client.post("/api/tasks", json={"title": "会議準備", "priority": "medium"})


def test_sort_by_priority(client):
    _setup_tasks(client)
    resp = client.get("/api/tasks", params={"sort": "priority"})
    priorities = [t["priority"] for t in resp.json()]
    assert priorities == ["high", "medium", "low"]


def test_search_by_title_keyword(client):
    _setup_tasks(client)
    resp = client.get("/api/tasks", params={"q": "資料"})
    titles = [t["title"] for t in resp.json()]
    assert titles == ["資料作成"]


def test_search_by_task_id(client):
    _setup_tasks(client)
    all_tasks = client.get("/api/tasks").json()
    target_id = all_tasks[0]["id"]
    resp = client.get("/api/tasks", params={"task_id": target_id})
    assert len(resp.json()) == 1
    assert resp.json()[0]["id"] == target_id


def test_filter_by_priority(client):
    _setup_tasks(client)
    resp = client.get("/api/tasks", params={"priority": "high"})
    assert len(resp.json()) == 1
    assert resp.json()[0]["priority"] == "high"


def test_filter_by_completed(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    t1 = client.post("/api/tasks", json={"title": "タスクA"}).json()
    client.post("/api/tasks", json={"title": "タスクB"})
    client.patch(f"/api/tasks/{t1['id']}/completion", json={"completed": True})

    resp = client.get("/api/tasks", params={"completed": True})
    assert len(resp.json()) == 1
    assert resp.json()[0]["id"] == t1["id"]


def test_combined_filter_and_sort(client):
    _setup_tasks(client)
    resp = client.get(
        "/api/tasks", params={"priority": "medium", "sort": "priority"}
    )
    titles = [t["title"] for t in resp.json()]
    assert titles == ["会議準備"]
