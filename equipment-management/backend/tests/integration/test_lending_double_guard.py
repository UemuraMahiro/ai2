"""二重ガードによる不整合状態からの二重貸出・二重返却防止を検証するintegration test(T048a)。

EqStore/LendStoreの一方のみが更新された不整合データを直接投入したうえで同一備品への貸出・返却を試行し、
EqStore状態確認またはLendStore未返却記録確認のいずれかで検知され409となり、
在庫状態・貸与記録が変更されないことを確認する。
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from src.models.lending_record import LendingRecord
from src.models.equipment import EquipmentStatus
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


def _register_equipment(client: TestClient) -> str:
    resp = client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    return resp.json()["id"]


def test_lend_blocked_by_eqstore_status_when_lentstore_shows_available(
    client: TestClient,
) -> None:
    """EqStore側がlentに更新済みだが対応する貸与記録が存在しない不整合(貸出処理中の障害を模擬)。"""
    equipment_id = _register_equipment(client)
    equipment_repo = EquipmentRepository()
    equipment = equipment_repo.get_by_id(equipment_id)
    assert equipment is not None
    equipment.status = EquipmentStatus.LENT
    equipment_repo.update(equipment)

    resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 409

    unchanged = equipment_repo.get_by_id(equipment_id)
    assert unchanged is not None
    assert unchanged.status == "lent"
    assert LendingRepository().list_all() == []


def test_lend_blocked_by_lendstore_unreturned_record_when_eqstore_shows_available(
    client: TestClient,
) -> None:
    """EqStore側はavailableのままだがLendStore側に未返却記録が残る不整合(返却処理中の障害を模擬)。"""
    equipment_id = _register_equipment(client)
    lending_repo = LendingRepository()
    now = LendingRecord.now()
    stray_record = LendingRecord(
        id=LendingRecord.new_id(),
        equipment_id=equipment_id,
        employee_number="E0002",
        lending_date="2026-08-10",
        return_due_date="2026-08-17",
        return_date=None,
        created_at=now,
        updated_at=now,
    )
    lending_repo.create(stray_record)

    resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 409

    unchanged_equipment = EquipmentRepository().get_by_id(equipment_id)
    assert unchanged_equipment is not None
    assert unchanged_equipment.status == "available"
    assert lending_repo.list_all() == [stray_record]


def test_return_blocked_by_lendstore_missing_record_when_eqstore_shows_lent(
    client: TestClient,
) -> None:
    """EqStore側がlentに更新済みだが対応する未返却の貸与記録が存在しない不整合(貸出処理中の障害を模擬)。"""
    equipment_id = _register_equipment(client)
    equipment_repo = EquipmentRepository()
    equipment = equipment_repo.get_by_id(equipment_id)
    assert equipment is not None
    equipment.status = EquipmentStatus.LENT
    equipment_repo.update(equipment)

    resp = client.post(
        f"/api/equipment/{equipment_id}/return",
        json={"return_date": "2026-08-20"},
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 409

    unchanged = equipment_repo.get_by_id(equipment_id)
    assert unchanged is not None
    assert unchanged.status == "lent"
    assert LendingRepository().list_all() == []
