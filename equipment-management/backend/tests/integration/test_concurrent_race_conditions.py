"""TOCTOU(check-then-write)レースコンディション対策の同時実行検証(実装レビュー指摘事項)。

lending_service.py / equipment_service.py に導入したthreading.Lockが、実際に同時多重
リクエストが発生した状況下でも二重貸出・二重返却・管理番号重複登録を防止できることを、
擬似的な並行リクエスト(ThreadPoolExecutor)で検証する。

ロックが正しく機能していれば「チェック→書き込み」区間全体が直列化されるため、複数スレッドの
チェック処理そのものを重ねることはできない。そこで書き込み処理(update/create)に意図的な
遅延を注入し、複数リクエストが確実にロック取得を競合するタイミングを作った上で、
成功が常に1件のみになることを検証する。
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from unittest.mock import patch

from fastapi.testclient import TestClient

from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository
from tests.conftest import ADMIN_HEADERS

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

CONCURRENCY = 10
INJECTED_DELAY_SECONDS = 0.05


def _register_equipment(client: TestClient) -> str:
    resp = client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def test_concurrent_lending_requests_prevent_double_lending(client: TestClient) -> None:
    """同一備品への貸出登録リクエストをN件同時発行しても、成功は1件のみで二重貸出は発生しない。"""
    equipment_id = _register_equipment(client)

    original_update = EquipmentRepository.update

    def slow_update(self, equipment):
        time.sleep(INJECTED_DELAY_SECONDS)
        return original_update(self, equipment)

    with patch.object(EquipmentRepository, "update", slow_update):
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
            futures = [
                executor.submit(
                    client.post,
                    f"/api/equipment/{equipment_id}/lending",
                    json=LENDING_PAYLOAD,
                    headers=ADMIN_HEADERS,
                )
                for _ in range(CONCURRENCY)
            ]
            responses = [f.result() for f in as_completed(futures)]

    status_codes = [r.status_code for r in responses]
    assert status_codes.count(200) == 1, f"成功件数が1件ではない: {status_codes}"
    assert status_codes.count(409) == CONCURRENCY - 1, f"想定外のステータス: {status_codes}"

    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "lent"
    unreturned_records = [
        r
        for r in LendingRepository().list_all()
        if r.equipment_id == equipment_id and r.return_date is None
    ]
    assert len(unreturned_records) == 1, f"未返却の貸与記録が1件ではない: {len(unreturned_records)}件"


def test_concurrent_return_requests_prevent_double_return(client: TestClient) -> None:
    """貸与中の同一備品への返却リクエストをN件同時発行しても、成功は1件のみで二重返却は発生しない。"""
    equipment_id = _register_equipment(client)
    lend_resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert lend_resp.status_code == 200, lend_resp.text

    original_update = EquipmentRepository.update

    def slow_update(self, equipment):
        time.sleep(INJECTED_DELAY_SECONDS)
        return original_update(self, equipment)

    with patch.object(EquipmentRepository, "update", slow_update):
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
            futures = [
                executor.submit(
                    client.post,
                    f"/api/equipment/{equipment_id}/return",
                    json=RETURN_PAYLOAD,
                    headers=ADMIN_HEADERS,
                )
                for _ in range(CONCURRENCY)
            ]
            responses = [f.result() for f in as_completed(futures)]

    status_codes = [r.status_code for r in responses]
    assert status_codes.count(200) == 1, f"成功件数が1件ではない: {status_codes}"
    assert status_codes.count(409) == CONCURRENCY - 1, f"想定外のステータス: {status_codes}"

    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "available"
    returned_records = [
        r
        for r in LendingRepository().list_all()
        if r.equipment_id == equipment_id and r.return_date is not None
    ]
    assert len(returned_records) == 1, f"返却済み記録が1件ではない: {len(returned_records)}件"


def test_concurrent_registration_same_management_number_prevents_duplicate(
    client: TestClient,
) -> None:
    """同一管理番号での備品登録リクエストをN件同時発行しても、成功は1件のみで管理番号重複が発生しない。"""
    original_create = EquipmentRepository.create

    def slow_create(self, equipment):
        time.sleep(INJECTED_DELAY_SECONDS)
        return original_create(self, equipment)

    with patch.object(EquipmentRepository, "create", slow_create):
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
            futures = [
                executor.submit(
                    client.post,
                    "/api/equipment",
                    json=EQUIPMENT_PAYLOAD,
                    headers=ADMIN_HEADERS,
                )
                for _ in range(CONCURRENCY)
            ]
            responses = [f.result() for f in as_completed(futures)]

    status_codes = [r.status_code for r in responses]
    assert status_codes.count(201) == 1, f"成功件数が1件ではない: {status_codes}"
    assert status_codes.count(400) == CONCURRENCY - 1, f"想定外のステータス: {status_codes}"

    matches = [
        e
        for e in EquipmentRepository().list_all()
        if e.management_number == EQUIPMENT_PAYLOAD["management_number"]
    ]
    assert len(matches) == 1, f"管理番号重複登録が発生した: {len(matches)}件"
