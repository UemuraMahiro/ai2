"""LendingService返却ロジックのunit test(T055/T055a)。"""
from __future__ import annotations

import pytest

from src.api.error_handlers import ConflictError, NotFoundError
from src.models.equipment import Equipment, EquipmentStatus
from src.models.lending_record import LendingRecord
from src.services.lending_service import LendingService
from src.services.validation import ValidationException
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository

LENDING_KWARGS = {
    "employee_number": "E0001",
    "lending_date": "2026-08-20",
    "return_due_date": "2026-08-27",
}


@pytest.fixture()
def equipment_repository(tmp_path) -> EquipmentRepository:
    return EquipmentRepository(tmp_path / "equipment.json")


@pytest.fixture()
def lending_repository(tmp_path) -> LendingRepository:
    return LendingRepository(tmp_path / "lending_records.json")


@pytest.fixture()
def service(equipment_repository, lending_repository) -> LendingService:
    return LendingService(lending_repository, equipment_repository)


def _create_available_equipment(equipment_repository: EquipmentRepository) -> Equipment:
    now = Equipment.now()
    equipment = Equipment(
        id=Equipment.new_id(),
        management_number="PC-0001",
        name="ノートPC",
        purchase_date="2026-08-01",
        price=120000,
        category_id="cat-pc",
        status=EquipmentStatus.AVAILABLE,
        created_at=now,
        updated_at=now,
    )
    return equipment_repository.create(equipment)


def _lend(service: LendingService, equipment_id: str) -> LendingRecord:
    return service.lend(equipment_id=equipment_id, **LENDING_KWARGS)


def test_return_updates_equipment_status_to_available(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    _lend(service, equipment.id)

    record = service.return_equipment(equipment_id=equipment.id, return_date="2026-08-25")
    assert record.return_date == "2026-08-25"

    updated = equipment_repository.get_by_id(equipment.id)
    assert updated is not None
    assert updated.status == EquipmentStatus.AVAILABLE


def test_return_nonexistent_equipment_raises_not_found(service: LendingService) -> None:
    with pytest.raises(NotFoundError):
        service.return_equipment(equipment_id="eq-notfound", return_date="2026-08-25")


def test_return_not_lent_equipment_raises_conflict(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    with pytest.raises(ConflictError):
        service.return_equipment(equipment_id=equipment.id, return_date="2026-08-25")


def test_return_missing_required_fields_raises_validation(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    _lend(service, equipment.id)
    with pytest.raises(ValidationException) as exc_info:
        service.return_equipment(equipment_id=equipment.id, return_date=None)
    fields = {e.field for e in exc_info.value.errors}
    assert "return_date" in fields


def test_return_date_before_lending_date_raises_validation(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    _lend(service, equipment.id)
    with pytest.raises(ValidationException) as exc_info:
        service.return_equipment(equipment_id=equipment.id, return_date="2026-08-01")
    assert any(e.field == "return_date" for e in exc_info.value.errors)


def test_return_double_guard_detects_missing_unreturned_record_even_if_equipment_status_lent(
    service: LendingService,
    equipment_repository: EquipmentRepository,
    lending_repository: LendingRepository,
) -> None:
    """T055a: EqStore側がlentでも、LendStore側に対応する未返却記録が見つからない不整合状態は
    409で検知し、在庫状態が変更されないことを検証する(返却側の整合性確認)。"""
    equipment = _create_available_equipment(equipment_repository)
    # EqStore/LendStore間の不整合をシミュレーション: statusはlentのまま、
    # LendStore側には未返却記録が存在しない(貸出処理中の障害等を模擬)状態を直接投入する
    equipment.status = EquipmentStatus.LENT
    equipment_repository.update(equipment)

    with pytest.raises(ConflictError):
        service.return_equipment(equipment_id=equipment.id, return_date="2026-08-25")

    unchanged_equipment = equipment_repository.get_by_id(equipment.id)
    assert unchanged_equipment is not None
    assert unchanged_equipment.status == EquipmentStatus.LENT
    assert lending_repository.list_all() == []
