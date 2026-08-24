"""返却シナリオ(quickstart.mdシナリオ4)のintegration test(T053)。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_HEADERS, DEPT_MANAGER_HEADERS

EQUIPMENT_PAYLOAD = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}

LENDING_PAYLOAD = {
    "employee_number": "E0001",
    "lending_date": "2026-08-20",
    "return_due_date": "2026-08-27",
}


def test_scenario4_return_then_conflict_then_validation_then_forbidden(client: TestClient) -> None:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]
    client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)

    # 1-2. 返却処理が完了し、在庫状態が即座に「貸与可能」に更新される(SC-003)
    resp = client.post(
        f"/api/equipment/{equipment_id}/return",
        json={"return_date": "2026-08-25"},
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 200
    assert resp.json()["equipment_id"] == equipment_id
    assert resp.json()["return_date"] == "2026-08-25"

    # 3-4. 「貸与可能」状態の備品への返却操作はエラーになり、在庫状態は変更されない(FR-010, FR-017)
    resp2 = client.post(
        f"/api/equipment/{equipment_id}/return",
        json={"return_date": "2026-08-26"},
        headers=ADMIN_HEADERS,
    )
    assert resp2.status_code == 409

    # 5-6. 貸与日より前の日付を返却日とした場合はエラー(FR-021)
    equipment_id2 = client.post(
        "/api/equipment",
        json={**EQUIPMENT_PAYLOAD, "management_number": "PC-0002"},
        headers=ADMIN_HEADERS,
    ).json()["id"]
    client.post(f"/api/equipment/{equipment_id2}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)
    resp3 = client.post(
        f"/api/equipment/{equipment_id2}/return",
        json={"return_date": "2026-08-01"},
        headers=ADMIN_HEADERS,
    )
    assert resp3.status_code == 400
    assert any(e["field"] == "return_date" for e in resp3.json()["errors"])

    # 7-8. dept_managerロールでは返却操作できない(FR-004a)、在庫状態は変更されない
    resp4 = client.post(
        f"/api/equipment/{equipment_id2}/return",
        json={"return_date": "2026-08-25"},
        headers=DEPT_MANAGER_HEADERS,
    )
    assert resp4.status_code == 403

    # 在庫状態が変更されていないことを、正常な返却が引き続き成功することで確認する
    resp5 = client.post(
        f"/api/equipment/{equipment_id2}/return",
        json={"return_date": "2026-08-25"},
        headers=ADMIN_HEADERS,
    )
    assert resp5.status_code == 200
