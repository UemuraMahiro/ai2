"""認証依存関数 (Cookie検証・401応答)。"""
from __future__ import annotations

from fastapi import Cookie, HTTPException, status

from src.models.user import User
from src.services.session_service import session_service


def get_current_user(session_id: str | None = Cookie(default=None)) -> User:
    """session_id Cookie を検証し、有効なユーザーを返す。無効なら 401。"""
    user = session_service.validate_session(session_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "認証が必要です"},
        )
    return user
