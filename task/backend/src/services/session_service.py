"""セッション管理サービス (FR-004 後発ログイン優先, FR-036 24時間タイムアウト)。"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from src.models.user import User
from src.storage.user_repository import UserRepository

SESSION_TIMEOUT = timedelta(hours=24)


class SessionService:
    def __init__(self, user_repository: UserRepository | None = None) -> None:
        self._users = user_repository or UserRepository()
        # session_id -> {"user_id": str, "issued_at": datetime}
        self._sessions: dict[str, dict] = {}

    def issue_session(self, user: User) -> str:
        """新しいセッションを発行し、旧セッションを即時無効化する (FR-004)。"""
        session_id = str(uuid.uuid4())
        self._sessions[session_id] = {
            "user_id": user.id,
            "issued_at": datetime.now(timezone.utc),
        }
        user.active_session_id = session_id
        self._users.update(user)
        return session_id

    def validate_session(self, session_id: str | None) -> User | None:
        """セッションが有効な場合はユーザーを返す。無効・期限切れの場合は None (FR-004, FR-036)。"""
        if not session_id or session_id not in self._sessions:
            return None
        record = self._sessions[session_id]
        if datetime.now(timezone.utc) - record["issued_at"] > SESSION_TIMEOUT:
            del self._sessions[session_id]
            return None
        user = self._users.get_by_id(record["user_id"])
        if user is None or user.active_session_id != session_id:
            # 別端末ログインにより無効化されたセッション
            return None
        return user

    def invalidate_session(self, session_id: str) -> None:
        """明示的なログアウト。"""
        self._sessions.pop(session_id, None)

    def invalidate_all_sessions_for_user(self, user: User) -> None:
        """パスワード更新時等、全セッションを無効化する (FR-018, FR-019)。"""
        to_remove = [sid for sid, r in self._sessions.items() if r["user_id"] == user.id]
        for sid in to_remove:
            del self._sessions[sid]
        user.active_session_id = None
        self._users.update(user)


# アプリケーション全体で単一インスタンスを共有する（インメモリセッションストア）
session_service = SessionService()
