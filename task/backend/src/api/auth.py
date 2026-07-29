"""認証 API (FR-001〜004, 018, 019)。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status

from src.api.dependencies import get_current_user
from src.models.user import Credentials, PasswordUpdateInput, User, UserPublic
from src.services.auth_service import hash_password, verify_password
from src.services.session_service import session_service
from src.storage.user_repository import UserRepository

router = APIRouter(prefix="/api/auth", tags=["auth"])
_users = UserRepository()

COOKIE_NAME = "session_id"


def _set_session_cookie(response: Response, session_id: str) -> None:
    # persistent=false のブラウザセッション Cookie（max_age を指定しない）(FR-036)
    response.set_cookie(
        key=COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite="lax",
    )


@router.post("/signup", status_code=status.HTTP_201_CREATED, response_model=UserPublic)
def signup(credentials: Credentials, response: Response) -> UserPublic:
    if _users.get_by_username(credentials.username) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "USERNAME_TAKEN", "message": "ユーザー名は既に使用されています"},
        )
    user = _users.create(credentials.username, hash_password(credentials.password))
    session_id = session_service.issue_session(user)
    _set_session_cookie(response, session_id)
    return UserPublic(id=user.id, username=user.username, created_at=user.created_at)


@router.post("/login", response_model=UserPublic)
def login(credentials: Credentials, response: Response) -> UserPublic:
    user = _users.get_by_username(credentials.username)
    if user is None or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "ユーザー名またはパスワードが正しくありません"},
        )
    # 後発ログイン優先: 新しいセッションを発行し旧セッションを無効化する (FR-004)
    session_id = session_service.issue_session(user)
    _set_session_cookie(response, session_id)
    return UserPublic(id=user.id, username=user.username, created_at=user.created_at)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def logout(response: Response, current_user: User = Depends(get_current_user)) -> None:
    if current_user.active_session_id:
        session_service.invalidate_session(current_user.active_session_id)
    response.delete_cookie(COOKIE_NAME)


@router.put("/password", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def update_password(
    payload: PasswordUpdateInput,
    current_user: User = Depends(get_current_user),
) -> None:
    current_password = payload.current_password
    new_password = payload.new_password
    if not verify_password(current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CURRENT_PASSWORD", "message": "現在のパスワードが正しくありません"},
        )
    current_user.password_hash = hash_password(new_password)
    _users.update(current_user)
    # パスワード更新時は全セッションを無効化する (FR-018, FR-019)
    session_service.invalidate_all_sessions_for_user(current_user)
