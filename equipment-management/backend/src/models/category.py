"""カテゴリマスタモデル(参照専用、data-model.md 3. カテゴリマスタ)。"""
from __future__ import annotations

from pydantic import BaseModel


class Category(BaseModel):
    id: str
    name: str
