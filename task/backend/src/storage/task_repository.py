"""Task リポジトリ (data/tasks.json)。"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

from src.models.task import Task
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class TaskRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "tasks.json")

    def _load(self) -> list[dict]:
        data = self._store.read()
        return data.get("tasks", [])

    def _save(self, tasks: list[dict]) -> None:
        self._store.write({"tasks": tasks})

    def list_by_owner(self, owner_id: str) -> list[Task]:
        return [Task(**t) for t in self._load() if t["owner_id"] == owner_id]

    def list_all(self) -> list[Task]:
        return [Task(**t) for t in self._load()]

    def get_by_id(self, task_id: str) -> Task | None:
        for t in self._load():
            if t["id"] == task_id:
                return Task(**t)
        return None

    def create(self, task: Task) -> Task:
        tasks = self._load()
        tasks.append(task.model_dump(exclude={"progress_display"}))
        self._save(tasks)
        return task

    def update(self, task: Task) -> Task:
        tasks = self._load()
        task.updated_at = datetime.now(timezone.utc).isoformat()
        for i, t in enumerate(tasks):
            if t["id"] == task.id:
                tasks[i] = task.model_dump(exclude={"progress_display"})
                break
        self._save(tasks)
        return task

    def delete(self, task_id: str) -> None:
        tasks = [t for t in self._load() if t["id"] != task_id]
        self._save(tasks)

    @staticmethod
    def new_id() -> str:
        return str(uuid.uuid4())
