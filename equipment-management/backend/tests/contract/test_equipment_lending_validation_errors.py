"""貸出における返却予定日検証違反(FR-014)等の入力チェックのcontract test(T045)。

spec.md 受入シナリオ(ユーザーストーリー2 #3 / ユーザーストーリー3 #5 / ユーザーストーリー4 #4)に対応する。
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_HEADERS

EQUIPMENT_PAYLOAD = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}


def _register_equipment(client: TestClient) -> str:
    resp = client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    return resp.json()["id"]


def test_lend_return_due_date_before_lending_date_reports_field_message(
    client: TestClient,
) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-01",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    assert len(errors) == 1
    assert errors[0]["field"] == "return_due_date"
    assert errors[0]["message"] == "返却予定日は貸与日以降の日付を入力してください"


def test_lend_return_due_date_equal_to_lending_date_is_allowed(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026-08-20",
            "return_due_date": "2026-08-20",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 200, resp.text


def test_lend_missing_employee_number_and_invalid_return_due_date_returns_both_errors(
    client: TestClient,
) -> None:
    """複数の入力チェック違反(必須項目未入力+日付形式不正)が同時に検出されること(FR-018)。"""
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": None,
            "lending_date": "2026-08-20",
            "return_due_date": "2026/08/27",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    assert fields == {"employee_number", "return_due_date"}


def test_lend_malformed_lending_date_returns_400(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={
            "employee_number": "E0001",
            "lending_date": "2026/08/20",
            "return_due_date": "2026-08-27",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    assert "lending_date" in fields
