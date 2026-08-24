"""貸出シナリオ(quickstart.mdシナリオ2)のintegration test。"""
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


def test_scenario2_lend_then_conflict_then_validation_then_forbidden(client: TestClient) -> None:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]

    # 1-2. 貸出登録が完了し、在庫状態が「貸与中」に更新される(SC-002)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-27",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 200
    assert resp.json()["equipment_id"] == equipment_id

    # 3-4. 同じ備品への再貸出はエラーになり、在庫状態は変更されない(FR-007, FR-017)
    resp2 = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": "E0002",
            "lending_date": "2026-08-21",
            "return_due_date": "2026-08-28",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp2.status_code == 409

    # 5-6. 返却予定日が貸与日より前の場合はエラー(FR-014)
    equipment_id2 = client.post(
        "/api/equipment",
        json={**EQUIPMENT_PAYLOAD, "management_number": "PC-0002"},
        headers=ADMIN_HEADERS,
    ).json()["id"]
    resp3 = client.post(
        f"/api/equipment/{equipment_id2}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-01",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp3.status_code == 400
    assert any(e["field"] == "return_due_date" for e in resp3.json()["errors"])

    # 7-8. dept_managerロールでは貸出登録できない(FR-004a)、在庫状態は変更されない
    resp4 = client.post(
        f"/api/equipment/{equipment_id2}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-27",
        },
        headers=DEPT_MANAGER_HEADERS,
    )
    assert resp4.status_code == 403

    # 在庫状態が変更されていないことを、正常な貸出が引き続き成功することで確認する(GET一覧はUS6実装後に検証)
    resp5 = client.post(
        f"/api/equipment/{equipment_id2}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-27",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp5.status_code == 200
