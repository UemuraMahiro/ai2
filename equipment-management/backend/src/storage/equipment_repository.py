"""備品リポジトリ(data/equipment.json)。"""
from __future__ import annotations

from pathlib import Path

from src.models.equipment import Equipment
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class EquipmentRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "equipment.json")

    def list_all(self) -> list[Equipment]:
        return [Equipment(**e) for e in self._store.read()]

    def get_by_id(self, equipment_id: str) -> Equipment | None:
        for e in self._store.read():
            if e["id"] == equipment_id:
                return Equipment(**e)
        return None

    def find_by_management_number(self, management_number: str) -> Equipment | None:
        for e in self._store.read():
            if e["management_number"] == management_number:
                return Equipment(**e)
        return None

    def create(self, equipment: Equipment) -> Equipment:
        items = self._store.read()
        items.append(equipment.model_dump(mode="json"))
        self._store.write(items)
        return equipment

    def update(self, equipment: Equipment) -> Equipment:
        items = self._store.read()
        for i, e in enumerate(items):
            if e["id"] == equipment.id:
                items[i] = equipment.model_dump(mode="json")
                break
        self._store.write(items)
        return equipment
