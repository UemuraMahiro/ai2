"""社員マスタリポジトリ(参照専用、data/employees.json)。"""
from __future__ import annotations

from pathlib import Path

from src.models.employee import Employee
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class EmployeeRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "employees.json")

    def list_all(self) -> list[Employee]:
        return [Employee(**e) for e in self._store.read()]

    def get_by_number(self, employee_number: str) -> Employee | None:
        for e in self._store.read():
            if e["employee_number"] == employee_number:
                return Employee(**e)
        return None
