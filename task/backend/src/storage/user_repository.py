"""User リポジトリ (data/users.json)。"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

from src.models.user import User
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class UserRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "users.json")

    def _load(self) -> list[dict]:
        data = self._store.read()
        return data.get("users", [])

    def _save(self, users: list[dict]) -> None:
        self._store.write({"users": users})

    def list_all(self) -> list[User]:
        return [User(**u) for u in self._load()]

    def get_by_id(self, user_id: str) -> User | None:
        for u in self._load():
            if u["id"] == user_id:
                return User(**u)
        return None

    def get_by_username(self, username: str) -> User | None:
        for u in self._load():
            if u["username"] == username:
                return User(**u)
        return None

    def create(self, username: str, password_hash: str) -> User:
        users = self._load()
        user = User(
            id=str(uuid.uuid4()),
            username=username,
            password_hash=password_hash,
            active_session_id=None,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        users.append(user.model_dump())
        self._save(users)
        return user

    def update(self, user: User) -> User:
        users = self._load()
        for i, u in enumerate(users):
            if u["id"] == user.id:
                users[i] = user.model_dump()
                break
        self._save(users)
        return user
