"""備品登録シナリオ(quickstart.mdシナリオ1)のintegration test。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_HEADERS, DEPT_MANAGER_HEADERS


def test_scenario1_register_then_duplicate_then_forbidden(client: TestClient) -> None:
    payload = {
        "management_number": "PC-0001",
        "name": "ノートPC",
        "purchase_date": "2026-08-01",
        "price": 120000,
        "category_id": "cat-pc",
    }

    # 1-3. 登録完了メッセージと備品IDが返却され、「貸与可能」状態で反映される(SC-001)
    resp = client.post("/api/equipment", json=payload, headers=ADMIN_HEADERS)
    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "available"
    equipment_id = body["id"]

    # 4-5. 同じ管理番号で再登録するとエラーになり、既存データは変更されない(FR-013, FR-017)
    resp2 = client.post("/api/equipment", json=payload, headers=ADMIN_HEADERS)
    assert resp2.status_code == 400
    assert any(e["field"] == "management_number" for e in resp2.json()["errors"])

    # 既存データが変更されていないことを一覧で確認できることの前提として、同一IDのままであること
    resp3 = client.post(
        "/api/equipment",
        json={**payload, "management_number": "PC-0002"},
        headers=ADMIN_HEADERS,
    )
    assert resp3.status_code == 201
    assert resp3.json()["id"] != equipment_id

    # 6-7. dept_managerロールでは登録できない(FR-004a)
    resp4 = client.post(
        "/api/equipment",
        json={**payload, "management_number": "PC-0003"},
        headers=DEPT_MANAGER_HEADERS,
    )
    assert resp4.status_code == 403
