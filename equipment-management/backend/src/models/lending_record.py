"""貸与記録モデル(data-model.md 2. 貸与記録)。"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from pydantic import BaseModel


class LendingRecord(BaseModel):
    id: str
    equipment_id: str
    employee_number: str
    lending_date: str
    return_due_date: str
    return_date: str | None = None
    created_at: str
    updated_at: str

    @staticmethod
    def new_id() -> str:
        return f"lr-{uuid.uuid4().hex[:8]}"

    @staticmethod
    def now() -> str:
        return datetime.now(timezone.utc).isoformat()
