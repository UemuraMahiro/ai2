"""T080: 全画面操作1秒以内の性能検証テスト (FR-031, SC-002)。"""
from __future__ import annotations

import time


def test_task_list_endpoint_responds_within_one_second(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    for i in range(50):
        client.post("/api/tasks", json={"title": f"タスク{i}"})

    start = time.perf_counter()
    resp = client.get("/api/tasks")
    elapsed = time.perf_counter() - start

    assert resp.status_code == 200
    assert elapsed < 1.0


def test_task_creation_endpoint_responds_within_one_second(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})

    start = time.perf_counter()
    resp = client.post("/api/tasks", json={"title": "性能テストタスク"})
    elapsed = time.perf_counter() - start

    assert resp.status_code == 201
    assert elapsed < 1.0
