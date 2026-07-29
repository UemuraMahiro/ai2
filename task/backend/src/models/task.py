"""Task エンティティモデル (data-model.md 準拠)。"""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum

from pydantic import BaseModel, Field, field_validator, model_validator


class Priority(str, Enum):
    high = "high"
    medium = "medium"
    low = "low"


class ProgressDisplay(BaseModel):
    label: str
    color: str  # red | normal | green


class TaskInput(BaseModel):
    """タスク登録・編集時の入力 (FR-005, FR-006, FR-011, FR-023, FR-035)。"""

    title: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    priority: Priority = Priority.medium
    start_date_planned: str | None = None
    end_date_planned: str | None = None
    start_date_actual: str | None = None
    end_date_actual: str | None = None
    parent_id: str | None = Field(
        default=None, description="WBS 上の親タスク ID。null の場合は WBS のルート項目"
    )

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("title は空文字にできません")
        return v

    @model_validator(mode="after")
    def validate_date_range(self) -> "TaskInput":
        if (
            self.start_date_planned
            and self.end_date_planned
            and self.start_date_planned > self.end_date_planned
        ):
            raise ValueError("start_date_planned は end_date_planned 以前である必要があります")
        return self


class Task(BaseModel):
    """永続化される Task エンティティ。"""

    id: str
    owner_id: str
    title: str
    description: str | None = None
    priority: Priority = Priority.medium
    start_date_planned: str | None = None
    end_date_planned: str | None = None
    start_date_actual: str | None = None
    end_date_actual: str | None = None
    completed: bool = False
    parent_id: str | None = None
    man_days: float | None = Field(
        default=None,
        description=(
            "工数（人日）。開始予定日・終了予定日と稼働日設定から自動算出される読み取り専用値"
        ),
    )
    deadline_color: str = "normal"  # yellow | red | normal（WBS 期限色分け）
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    progress_display: ProgressDisplay | None = None
