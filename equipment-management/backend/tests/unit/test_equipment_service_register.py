"""EquipmentService登録ロジックのunit test。"""
from __future__ import annotations

import pytest

from src.services.equipment_service import EquipmentService
from src.services.validation import ValidationException
from src.storage.equipment_repository import EquipmentRepository

VALID_KWARGS = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}


@pytest.fixture()
def service(tmp_path) -> EquipmentService:
    repo = EquipmentRepository(tmp_path / "equipment.json")
    return EquipmentService(repo)


def test_register_sets_status_available(service: EquipmentService) -> None:
    equipment = service.register(**VALID_KWARGS)
    assert equipment.status == "available"
    assert equipment.id.startswith("eq-")


def test_register_duplicate_management_number_raises(service: EquipmentService) -> None:
    service.register(**VALID_KWARGS)
    with pytest.raises(ValidationException) as exc_info:
        service.register(**VALID_KWARGS)
    assert any(e.field == "management_number" for e in exc_info.value.errors)


def test_register_name_too_long_raises(service: EquipmentService) -> None:
    with pytest.raises(ValidationException) as exc_info:
        service.register(**{**VALID_KWARGS, "name": "あ" * 51})
    assert any(e.field == "name" for e in exc_info.value.errors)


def test_register_non_positive_price_raises(service: EquipmentService) -> None:
    with pytest.raises(ValidationException) as exc_info:
        service.register(**{**VALID_KWARGS, "price": 0})
    assert any(e.field == "price" for e in exc_info.value.errors)


def test_register_invalid_purchase_date_raises(service: EquipmentService) -> None:
    with pytest.raises(ValidationException) as exc_info:
        service.register(**{**VALID_KWARGS, "purchase_date": "2026/08/01"})
    assert any(e.field == "purchase_date" for e in exc_info.value.errors)


def test_register_unknown_category_id_raises(service: EquipmentService) -> None:
    """FR-013/入力チェック定義「カテゴリ: 登録済みカテゴリマスタの値から選択」の検証(未実装、RED)。"""
    with pytest.raises(ValidationException) as exc_info:
        service.register(**{**VALID_KWARGS, "category_id": "cat-not-exists"})
    assert any(e.field == "category_id" for e in exc_info.value.errors)


def test_register_missing_required_fields_reports_all(service: EquipmentService) -> None:
    with pytest.raises(ValidationException) as exc_info:
        service.register(
            management_number=None,
            name=None,
            purchase_date=None,
            price=None,
            category_id=None,
        )
    fields = {e.field for e in exc_info.value.errors}
    assert {"management_number", "name", "category_id", "price", "purchase_date"} <= fields
