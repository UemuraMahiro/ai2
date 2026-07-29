"""パスワードハッシュ化サービス (FR-002)。"""
from __future__ import annotations

from passlib.context import CryptContext

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    """平文パスワードを bcrypt でハッシュ化する。平文は保存しない (FR-002)。"""
    return _pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """平文パスワードとハッシュを比較検証する。"""
    return _pwd_context.verify(password, password_hash)
