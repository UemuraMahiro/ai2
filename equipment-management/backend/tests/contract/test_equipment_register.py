"""POST /api/equipment のcontract test(FR-001,002,004a,011〜013,019,020)。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_HEADERS, DEPT_MANAGER_HEADERS

VALID_PAYLOAD = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}


def test_register_success_returns_201_with_available_status(client: TestClient) -> None:
    resp = client.post("/api/equipment", json=VALID_PAYLOAD, headers=ADMIN_HEADERS)
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["management_number"] == "PC-0001"
    assert body["status"] == "available"
    assert "id" in body


def test_register_duplicate_management_number_returns_400(client: TestClient) -> None:
    client.post("/api/equipment", json=VALID_PAYLOAD, headers=ADMIN_HEADERS)
    resp = client.post("/api/equipment", json=VALID_PAYLOAD, headers=ADMIN_HEADERS)
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    assert any(e["field"] == "management_number" for e in errors)


def test_register_missing_required_fields_returns_400(client: TestClient) -> None:
    resp = client.post("/api/equipment", json={}, headers=ADMIN_HEADERS)
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    assert {"management_number", "name", "category_id", "price", "purchase_date"} <= fields


def test_register_as_dept_manager_returns_403(client: TestClient) -> None:
    resp = client.post("/api/equipment", json=VALID_PAYLOAD, headers=DEPT_MANAGER_HEADERS)
    assert resp.status_code == 403


def test_register_without_role_header_returns_401(client: TestClient) -> None:
    resp = client.post("/api/equipment", json=VALID_PAYLOAD)
    assert resp.status_code == 401


def test_register_with_invalid_role_header_returns_401(client: TestClient) -> None:
    resp = client.post(
        "/api/equipment", json=VALID_PAYLOAD, headers={"X-User-Role": "guest"}
    )
    assert resp.status_code == 401
