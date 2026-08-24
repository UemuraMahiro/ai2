"""カテゴリマスタリポジトリ(参照専用、data/categories.json)。"""
from __future__ import annotations

from pathlib import Path

from src.models.category import Category
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class CategoryRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "categories.json")

    def list_all(self) -> list[Category]:
        return [Category(**c) for c in self._store.read()]

    def get_by_id(self, category_id: str) -> Category | None:
        for c in self._store.read():
            if c["id"] == category_id:
                return Category(**c)
        return None
