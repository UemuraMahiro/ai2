"""`GET /api/equipment`のcontract test(T062、FR-003,004)。"""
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


def test_list_success_returns_200_with_items_and_total(client: TestClient) -> None:
    client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    resp = client.get("/api/equipment", headers=ADMIN_HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["total"] == 1
    assert len(body["items"]) == 1
    assert body["items"][0]["management_number"] == "PC-0001"


def test_list_pagination_limits_items_per_page(client: TestClient) -> None:
    for i in range(3):
        client.post(
            "/api/equipment",
            json={**EQUIPMENT_PAYLOAD, "management_number": f"PC-000{i}"},
            headers=ADMIN_HEADERS,
        )

    resp = client.get("/api/equipment?page=1&page_size=2", headers=ADMIN_HEADERS)
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 3
    assert len(body["items"]) == 2

    resp2 = client.get("/api/equipment?page=2&page_size=2", headers=ADMIN_HEADERS)
    body2 = resp2.json()
    assert body2["total"] == 3
    assert len(body2["items"]) == 1


def test_list_as_dept_manager_returns_200(client: TestClient) -> None:
    resp = client.get("/api/equipment", headers=DEPT_MANAGER_HEADERS)
    assert resp.status_code == 200


def test_list_without_role_header_returns_401(client: TestClient) -> None:
    resp = client.get("/api/equipment")
    assert resp.status_code == 401


def test_list_with_invalid_role_header_returns_401(client: TestClient) -> None:
    resp = client.get("/api/equipment", headers={"X-User-Role": "guest"})
    assert resp.status_code == 401
