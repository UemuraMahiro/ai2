"""`X-User-Role`ヘッダによるロール判定スタブ(FR-004の暫定認可基盤)。

ログイン認証・ユーザー/ロール管理は本機能のスコープ外(research.md #3)。
将来の認証機能実装時にこのスタブを置換する前提。
"""
from __future__ import annotations

from fastapi import Depends, Header

from src.api.error_handlers import ForbiddenError, UnauthorizedError

VALID_ROLES = {"admin", "dept_manager"}


def get_user_role(x_user_role: str | None = Header(default=None, alias="X-User-Role")) -> str:
    """`X-User-Role`ヘッダを検証する。無し/不正な値の場合は401。"""
    if x_user_role is None or x_user_role not in VALID_ROLES:
        raise UnauthorizedError()
    return x_user_role


def require_admin(role: str = Depends(get_user_role)) -> str:
    """`admin`ロールのみ許可する(備品登録・貸出・返却)。"""
    if role != "admin":
        raise ForbiddenError()
    return role


def require_admin_or_dept_manager(role: str = Depends(get_user_role)) -> str:
    """`admin`または`dept_manager`ロールを許可する(備品一覧閲覧、FR-004)。"""
    return role
