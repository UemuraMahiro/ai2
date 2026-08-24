"""EquipmentService一覧ロジック(ページング・貸与先解決)のunit test(T064)。"""
from __future__ import annotations

import pytest

from src.models.equipment import EquipmentStatus
from src.models.lending_record import LendingRecord
from src.services.equipment_service import EquipmentService
from src.storage.category_repository import CategoryRepository
from src.storage.employee_repository import EmployeeRepository
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository

VALID_KWARGS = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}


@pytest.fixture()
def equipment_repository(tmp_path) -> EquipmentRepository:
    return EquipmentRepository(tmp_path / "equipment.json")


@pytest.fixture()
def category_repository(tmp_path) -> CategoryRepository:
    repo = CategoryRepository(tmp_path / "categories.json")
    repo._store.write([{"id": "cat-pc", "name": "PC"}])
    return repo


@pytest.fixture()
def employee_repository(tmp_path) -> EmployeeRepository:
    repo = EmployeeRepository(tmp_path / "employees.json")
    repo._store.write([{"employee_number": "E0001", "name": "山田太郎"}])
    return repo


@pytest.fixture()
def lending_repository(tmp_path) -> LendingRepository:
    return LendingRepository(tmp_path / "lending_records.json")


@pytest.fixture()
def service(
    equipment_repository, category_repository, employee_repository, lending_repository
) -> EquipmentService:
    return EquipmentService(
        equipment_repository, category_repository, employee_repository, lending_repository
    )


def test_list_resolves_category_name(
    service: EquipmentService,
) -> None:
    service.register(**VALID_KWARGS)
    items, total = service.list_equipment()
    assert total == 1
    assert items[0]["category_name"] == "PC"
    assert items[0]["lending"] is None


def test_list_resolves_lending_employee_name_when_lent(
    service: EquipmentService,
    equipment_repository: EquipmentRepository,
    lending_repository: LendingRepository,
) -> None:
    equipment = service.register(**VALID_KWARGS)
    equipment.status = EquipmentStatus.LENT
    equipment_repository.update(equipment)
    now = LendingRecord.now()
    lending_repository.create(
        LendingRecord(
            id=LendingRecord.new_id(),
            equipment_id=equipment.id,
            employee_number="E0001",
            lending_date="2026-08-20",
            return_due_date="2026-08-27",
            return_date=None,
            created_at=now,
            updated_at=now,
        )
    )

    items, _ = service.list_equipment()
    item = next(i for i in items if i["id"] == equipment.id)
    assert item["lending"] == {"employee_number": "E0001", "employee_name": "山田太郎"}


def test_list_paginates_results(service: EquipmentService) -> None:
    for i in range(3):
        service.register(**{**VALID_KWARGS, "management_number": f"PC-000{i}"})

    items, total = service.list_equipment(page=1, page_size=2)
    assert total == 3
    assert len(items) == 2

    items_page2, total2 = service.list_equipment(page=2, page_size=2)
    assert total2 == 3
    assert len(items_page2) == 1
