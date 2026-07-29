"""稼働日設定 API (FR-029, FR-030, FR-034)。"""
from __future__ import annotations

from fastapi import APIRouter, Depends

from src.api.dependencies import get_current_user
from src.models.calendar_setting import CalendarSetting
from src.models.user import User
from src.storage.calendar_setting_repository import CalendarSettingRepository

router = APIRouter(prefix="/api/users/me/calendar-settings", tags=["calendar"])
_repo = CalendarSettingRepository()


@router.get("", response_model=CalendarSetting)
def get_calendar_settings(current_user: User = Depends(get_current_user)) -> CalendarSetting:
    return _repo.get_by_user(current_user.id)


@router.put("", response_model=CalendarSetting)
def update_calendar_settings(
    data: CalendarSetting, current_user: User = Depends(get_current_user)
) -> CalendarSetting:
    return _repo.upsert(current_user.id, data)
