"""WbsItem リポジトリ (data/wbs.json)。"""
from __future__ import annotations

import uuid
from pathlib import Path

from src.models.wbs_item import WbsItem
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class WbsRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "wbs.json")

    def _load(self) -> list[dict]:
        data = self._store.read()
        return data.get("items", [])

    def _save(self, items: list[dict]) -> None:
        self._store.write({"items": items})

    def list_by_task(self, task_id: str) -> list[WbsItem]:
        return [WbsItem(**i) for i in self._load() if i["task_id"] == task_id]

    def get_by_id(self, item_id: str) -> WbsItem | None:
        for i in self._load():
            if i["id"] == item_id:
                return WbsItem(**i)
        return None

    def create(self, item: WbsItem) -> WbsItem:
        items = self._load()
        items.append(item.model_dump())
        self._save(items)
        return item

    def update(self, item: WbsItem) -> WbsItem:
        items = self._load()
        for i, it in enumerate(items):
            if it["id"] == item.id:
                items[i] = item.model_dump()
                break
        self._save(items)
        return item

    def delete_recursive(self, item_id: str) -> None:
        """指定項目とその子孫を再帰的に削除する。"""
        items = self._load()
        to_delete: set[str] = set()

        def collect(target_id: str) -> None:
            to_delete.add(target_id)
            for it in items:
                if it.get("parent_id") == target_id:
                    collect(it["id"])

        collect(item_id)
        remaining = [it for it in items if it["id"] not in to_delete]
        self._save(remaining)

    @staticmethod
    def new_id() -> str:
        return str(uuid.uuid4())
