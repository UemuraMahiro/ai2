"""貸与記録リポジトリ(data/lending_records.json)。"""
from __future__ import annotations

from pathlib import Path

from src.models.lending_record import LendingRecord
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class LendingRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "lending_records.json")

    def list_all(self) -> list[LendingRecord]:
        return [LendingRecord(**r) for r in self._store.read()]

    def get_by_id(self, record_id: str) -> LendingRecord | None:
        for r in self._store.read():
            if r["id"] == record_id:
                return LendingRecord(**r)
        return None

    def find_unreturned_by_equipment_id(self, equipment_id: str) -> LendingRecord | None:
        """対象備品IDに対する未返却(return_date未設定)の貸与記録を検索する(二重ガード用)。"""
        for r in self._store.read():
            if r["equipment_id"] == equipment_id and r.get("return_date") is None:
                return LendingRecord(**r)
        return None

    def create(self, record: LendingRecord) -> LendingRecord:
        items = self._store.read()
        items.append(record.model_dump(mode="json"))
        self._store.write(items)
        return record

    def update(self, record: LendingRecord) -> LendingRecord:
        items = self._store.read()
        for i, r in enumerate(items):
            if r["id"] == record.id:
                items[i] = record.model_dump(mode="json")
                break
        self._store.write(items)
        return record
