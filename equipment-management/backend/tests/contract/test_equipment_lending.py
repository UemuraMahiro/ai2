"""POST /api/equipment/{equipmentId}/lending のcontract test(FR-005〜007,014)。"""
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


def _register_equipment(client: TestClient) -> str:
    resp = client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    return resp.json()["id"]


def test_lend_success_returns_200_and_updates_status(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["equipment_id"] == equipment_id
    assert body["employee_number"] == "E0001"
    assert body["return_date"] is None


def test_lend_nonexistent_equipment_returns_404(client: TestClient) -> None:
    resp = client.post(
        "/api/equipment/eq-notfound/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 404


def test_lend_already_lent_returns_409(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 409


def test_lend_missing_required_fields_returns_400(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(f"/api/equipment/{equipment_id}/lending", json={}, headers=ADMIN_HEADERS)
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    assert {"employee_number", "lending_date", "return_due_date"} <= fields


def test_lend_return_due_date_before_lending_date_returns_400(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json={**LENDING_PAYLOAD, "return_due_date": "2026-08-01"},
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    assert any(e["field"] == "return_due_date" for e in resp.json()["errors"])


def test_lend_as_dept_manager_returns_403(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=DEPT_MANAGER_HEADERS
    )
    assert resp.status_code == 403


def test_lend_without_role_header_returns_401(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD)
    assert resp.status_code == 401


def test_lend_with_invalid_role_header_returns_401(client: TestClient) -> None:
    equipment_id = _register_equipment(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/lending",
        json=LENDING_PAYLOAD,
        headers={"X-User-Role": "guest"},
    )
    assert resp.status_code == 401
