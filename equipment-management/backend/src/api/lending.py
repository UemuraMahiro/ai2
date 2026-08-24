"""貸出・返却エンドポイント(FR-005〜010,014,021)。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel

from src.api.dependencies import require_admin
from src.models.lending_record import LendingRecord
from src.services.lending_service import LendingService

router = APIRouter(prefix="/api/equipment", tags=["lending"])
_service = LendingService()


class LendingCreateRequest(BaseModel):
    employee_number: str | None = None
    lending_date: str | None = None
    return_due_date: str | None = None


class ReturnRequest(BaseModel):
    return_date: str | None = None


class LendingRecordResponse(BaseModel):
    id: str
    equipment_id: str
    employee_number: str
    lending_date: str
    return_due_date: str
    return_date: str | None

    @classmethod
    def from_record(cls, record: LendingRecord) -> "LendingRecordResponse":
        return cls(**record.model_dump(exclude={"created_at", "updated_at"}))


@router.post(
    "/{equipment_id}/lending", status_code=status.HTTP_200_OK, response_model=LendingRecordResponse
)
def lend_equipment(
    equipment_id: str, data: LendingCreateRequest, _role: str = Depends(require_admin)
) -> LendingRecordResponse:
    record = _service.lend(
        equipment_id=equipment_id,
        employee_number=data.employee_number,
        lending_date=data.lending_date,
        return_due_date=data.return_due_date,
    )
    return LendingRecordResponse.from_record(record)


@router.post(
    "/{equipment_id}/return", status_code=status.HTTP_200_OK, response_model=LendingRecordResponse
)
def return_equipment(
    equipment_id: str, data: ReturnRequest, _role: str = Depends(require_admin)
) -> LendingRecordResponse:
    record = _service.return_equipment(equipment_id=equipment_id, return_date=data.return_date)
    return LendingRecordResponse.from_record(record)
