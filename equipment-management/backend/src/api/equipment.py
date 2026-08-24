"""備品登録・一覧表示エンドポイント(FR-001〜004,011〜013,019,020)。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel

from src.api.dependencies import require_admin, require_admin_or_dept_manager
from src.models.equipment import Equipment, EquipmentStatus
from src.services.equipment_service import EquipmentService

router = APIRouter(prefix="/api/equipment", tags=["equipment"])
_service = EquipmentService()


class EquipmentCreateRequest(BaseModel):
    management_number: str | None = None
    name: str | None = None
    purchase_date: str | None = None
    price: float | None = None
    category_id: str | None = None


class EquipmentResponse(BaseModel):
    id: str
    management_number: str
    name: str
    purchase_date: str
    price: float
    category_id: str
    status: EquipmentStatus

    @classmethod
    def from_equipment(cls, equipment: Equipment) -> "EquipmentResponse":
        return cls(**equipment.model_dump(exclude={"created_at", "updated_at"}))


class LendingSummary(BaseModel):
    employee_number: str
    employee_name: str | None


class EquipmentListItem(BaseModel):
    id: str
    management_number: str
    name: str
    status: EquipmentStatus
    category_id: str
    category_name: str | None
    lending: LendingSummary | None


class EquipmentListResponse(BaseModel):
    items: list[EquipmentListItem]
    total: int


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EquipmentResponse)
def register_equipment(
    data: EquipmentCreateRequest, _role: str = Depends(require_admin)
) -> EquipmentResponse:
    equipment = _service.register(
        management_number=data.management_number,
        name=data.name,
        purchase_date=data.purchase_date,
        price=data.price,
        category_id=data.category_id,
    )
    return EquipmentResponse.from_equipment(equipment)


@router.get("", response_model=EquipmentListResponse)
def list_equipment(
    page: int = 1,
    page_size: int = 50,
    _role: str = Depends(require_admin_or_dept_manager),
) -> EquipmentListResponse:
    items, total = _service.list_equipment(page=page, page_size=page_size)
    return EquipmentListResponse(items=items, total=total)
