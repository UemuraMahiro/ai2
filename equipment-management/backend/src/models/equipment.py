"""備品モデル(data-model.md 1. 備品)。"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum

from pydantic import BaseModel


class EquipmentStatus(str, Enum):
    AVAILABLE = "available"
    LENT = "lent"
    DISPOSED = "disposed"


class Equipment(BaseModel):
    id: str
    management_number: str
    name: str
    purchase_date: str
    price: float
    category_id: str
    status: EquipmentStatus = EquipmentStatus.AVAILABLE
    created_at: str
    updated_at: str

    @staticmethod
    def new_id() -> str:
        return f"eq-{uuid.uuid4().hex[:8]}"

    @staticmethod
    def now() -> str:
        return datetime.now(timezone.utc).isoformat()
