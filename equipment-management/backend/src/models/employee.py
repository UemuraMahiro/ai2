"""社員マスタモデル(参照専用、data-model.md 4. 社員マスタ)。"""
from __future__ import annotations

from pydantic import BaseModel


class Employee(BaseModel):
    employee_number: str
    name: str
