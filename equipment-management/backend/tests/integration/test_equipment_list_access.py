"""一覧表示・アクセス制御シナリオ(quickstart.mdシナリオ5)のintegration test(T063)。"""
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


def test_scenario5_list_shows_details_and_enforces_role_header(client: TestClient) -> None:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]
    client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)

    # 1-2. admin/dept_managerロールで一覧を開くと、管理番号・備品名・状態・カテゴリ・貸与先が表示される(FR-003)
    for headers in (ADMIN_HEADERS, DEPT_MANAGER_HEADERS):
        resp = client.get("/api/equipment", headers=headers)
        assert resp.status_code == 200
        item = next(e for e in resp.json()["items"] if e["id"] == equipment_id)
        assert item["management_number"] == "PC-0001"
        assert item["name"] == "ノートPC"
        assert item["status"] == "lent"
        assert item["category_name"] == "PC"
        assert item["lending"]["employee_number"] == "E0001"
        assert item["lending"]["employee_name"] == "山田太郎"

    # 3-4. ロールヘッダ無し/不正な値では401が返り、一覧は取得できない(FR-004の暫定的な代替実装)
    resp_no_header = client.get("/api/equipment")
    assert resp_no_header.status_code == 401

    resp_invalid_header = client.get("/api/equipment", headers={"X-User-Role": "guest"})
    assert resp_invalid_header.status_code == 401
