"""POST /api/equipment/{equipmentId}/return のcontract test(T052、FR-008〜010,021)。"""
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

RETURN_PAYLOAD = {"return_date": "2026-08-25"}


def _register_and_lend(client: TestClient) -> str:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]
    client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)
    return equipment_id


def test_return_success_returns_200_and_updates_status(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["equipment_id"] == equipment_id
    assert body["return_date"] == "2026-08-25"

    list_resp = client.get("/api/equipment", headers=ADMIN_HEADERS)
    equipment = next(e for e in list_resp.json()["items"] if e["id"] == equipment_id)
    assert equipment["status"] == "available"


def test_return_nonexistent_equipment_returns_404(client: TestClient) -> None:
    resp = client.post(
        "/api/equipment/eq-notfound/return", json=RETURN_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 404


def test_return_not_lent_equipment_returns_409(client: TestClient) -> None:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]
    resp = client.post(
        f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 409


def test_return_missing_required_fields_returns_400(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(f"/api/equipment/{equipment_id}/return", json={}, headers=ADMIN_HEADERS)
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    assert "return_date" in fields


def test_return_date_before_lending_date_returns_400(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/return",
        json={"return_date": "2026-08-01"},
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    assert any(e["field"] == "return_date" for e in resp.json()["errors"])


def test_return_as_dept_manager_returns_403(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD, headers=DEPT_MANAGER_HEADERS
    )
    assert resp.status_code == 403


def test_return_without_role_header_returns_401(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD)
    assert resp.status_code == 401


def test_return_with_invalid_role_header_returns_401(client: TestClient) -> None:
    equipment_id = _register_and_lend(client)
    resp = client.post(
        f"/api/equipment/{equipment_id}/return",
        json=RETURN_PAYLOAD,
        headers={"X-User-Role": "guest"},
    )
    assert resp.status_code == 401
