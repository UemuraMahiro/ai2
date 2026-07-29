"""WbsItem エンティティモデル (data-model.md 準拠)。"""
from __future__ import annotations

from datetime import datetime, timezone

from pydantic import BaseModel, Field, field_validator


class WbsItemInput(BaseModel):
    """WBS 作業項目の登録・更新時の入力 (FR-024, FR-025, FR-037)。"""

    title: str = Field(min_length=1, max_length=200)
    parent_id: str | None = None
    man_days: float | None = Field(default=None, gt=0)
    start_date_planned: str | None = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("title は空文字にできません")
        return v


class WbsItem(BaseModel):
    """永続化される WbsItem エンティティ。"""

    id: str
    task_id: str
    parent_id: str | None = None
    title: str
    man_days: float | None = None
    start_date_planned: str | None = None
    end_date_planned: str | None = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class WbsItemResponse(BaseModel):
    """API レスポンス用（集計工数・期限色を含む）。"""

    id: str
    task_id: str
    parent_id: str | None = None
    title: str
    man_days: float | None = None
    aggregated_man_days: float | None = None
    start_date_planned: str | None = None
    end_date_planned: str | None = None
    deadline_color: str = "normal"  # yellow | red | normal
    created_at: str
