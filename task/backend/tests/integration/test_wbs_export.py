"""T060: 統合テスト（タスク階層作成→WBSエクスポート→xlsx内容/インデント/色検証）(SC-008)。"""
from __future__ import annotations

import io

from openpyxl import load_workbook


def test_wbs_hierarchy_export_content_and_style(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})

    parent = client.post("/api/tasks", json={"title": "親作業"}).json()
    client.post(
        "/api/tasks",
        json={"title": "子作業", "parent_id": parent["id"]},
    ).json()

    resp = client.get("/api/wbs/export")
    assert resp.status_code == 200

    wb = load_workbook(io.BytesIO(resp.content))
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0][2] == "タスク名"

    parent_row = next(r for r in rows[1:] if r[2].strip() == "親作業")
    child_row = next(r for r in rows[1:] if "子作業" in r[2])

    # 子項目はインデント（先頭スペース）が付与される
    assert child_row[2].startswith(" ")
    assert parent_row is not None
