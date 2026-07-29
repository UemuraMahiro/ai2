"""CalendarSetting エンティティモデル (data-model.md 準拠)。"""
from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class CalendarSetting(BaseModel):
    """稼働日設定 (FR-029, FR-030, FR-034)。"""

    weekends_enabled: bool = False
    national_holidays_enabled: bool = False
    paid_leave_dates: list[str] = Field(default_factory=list)

    @field_validator("paid_leave_dates")
    @classmethod
    def dedupe_dates(cls, v: list[str]) -> list[str]:
        # 重複を排除しつつ順序を保持する (FR-030)
        seen: set[str] = set()
        result: list[str] = []
        for d in v:
            if d not in seen:
                seen.add(d)
                result.append(d)
        return result
