"""LendingService貸出ロジックのunit test(T036/T036a)。"""
from __future__ import annotations

import pytest

from src.models.equipment import Equipment, EquipmentStatus
from src.models.lending_record import LendingRecord
from src.services.lending_service import LendingService
from src.services.validation import ValidationException
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository
from src.api.error_handlers import ConflictError, NotFoundError

VALID_KWARGS = {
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


def test_lend_updates_equipment_status_to_lent(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    record = service.lend(equipment_id=equipment.id, **VALID_KWARGS)
    assert record.equipment_id == equipment.id
    assert record.return_date is None
    updated = equipment_repository.get_by_id(equipment.id)
    assert updated is not None
    assert updated.status == EquipmentStatus.LENT


def test_lend_nonexistent_equipment_raises_not_found(service: LendingService) -> None:
    with pytest.raises(NotFoundError):
        service.lend(equipment_id="eq-notfound", **VALID_KWARGS)


def test_lend_already_lent_raises_conflict(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    service.lend(equipment_id=equipment.id, **VALID_KWARGS)
    with pytest.raises(ConflictError):
        service.lend(equipment_id=equipment.id, **VALID_KWARGS)


def test_lend_missing_required_fields_raises_validation(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    with pytest.raises(ValidationException) as exc_info:
        service.lend(
            equipment_id=equipment.id,
            employee_number=None,
            lending_date=None,
            return_due_date=None,
        )
    fields = {e.field for e in exc_info.value.errors}
    assert {"employee_number", "lending_date", "return_due_date"} <= fields


def test_lend_return_due_date_before_lending_date_raises_validation(
    service: LendingService, equipment_repository: EquipmentRepository
) -> None:
    equipment = _create_available_equipment(equipment_repository)
    with pytest.raises(ValidationException) as exc_info:
        service.lend(
            equipment_id=equipment.id,
            employee_number="E0001",
            lending_date="2026-08-20",
            return_due_date="2026-08-01",
        )
    assert any(e.field == "return_due_date" for e in exc_info.value.errors)


def test_lend_double_guard_detects_unreturned_record_even_if_equipment_status_available(
    service: LendingService,
    equipment_repository: EquipmentRepository,
    lending_repository: LendingRepository,
) -> None:
    """T036a: EqStore側がavailableでも、LendStore側に未返却記録が残る不整合状態は409で検知し、
    在庫状態・貸与記録が変更されないことを検証する(二重貸出防止の二重ガード)。"""
    equipment = _create_available_equipment(equipment_repository)
    # EqStore/LendStore間の不整合をシミュレーション: statusはavailableのまま、
    # LendStore側にのみ未返却の貸与記録が残っている状態を直接投入する
    now = LendingRecord.now()
    stray_record = LendingRecord(
        id=LendingRecord.new_id(),
        equipment_id=equipment.id,
        employee_number="E0002",
        lending_date="2026-08-10",
        return_due_date="2026-08-17",
        return_date=None,
        created_at=now,
        updated_at=now,
    )
    lending_repository.create(stray_record)

    with pytest.raises(ConflictError):
        service.lend(equipment_id=equipment.id, **VALID_KWARGS)

    # 在庫状態・貸与記録が変更されていないこと(FR-017)
    unchanged_equipment = equipment_repository.get_by_id(equipment.id)
    assert unchanged_equipment is not None
    assert unchanged_equipment.status == EquipmentStatus.AVAILABLE
    assert lending_repository.list_all() == [stray_record]
