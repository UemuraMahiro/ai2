"""User エンティティモデル (data-model.md 準拠)。"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from pydantic import BaseModel, Field, field_validator

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9]{3,20}$")


class User(BaseModel):
    """永続化される User エンティティ。"""

    id: str
    username: str
    password_hash: str
    active_session_id: str | None = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class UserPublic(BaseModel):
    """API レスポンス用の公開情報（パスワードハッシュを含まない）。"""

    id: str
    username: str
    created_at: str


class Credentials(BaseModel):
    """サインアップ・ログイン時の入力。"""

    username: str
    password: str = Field(min_length=8)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        if not USERNAME_PATTERN.match(v):
            raise ValueError("username は半角英数字・3〜20文字で指定してください")
        return v


class PasswordUpdateInput(BaseModel):
    """パスワード更新時の入力 (FR-018, FR-019)。"""

    current_password: str
    new_password: str = Field(min_length=8)
