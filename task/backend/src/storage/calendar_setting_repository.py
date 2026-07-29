"""CalendarSetting リポジトリ (data/calendar_settings.json)。"""
from __future__ import annotations

from pathlib import Path

from src.models.calendar_setting import CalendarSetting
from src.storage.json_store import JsonStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"

_DEFAULT = CalendarSetting(
    weekends_enabled=False, national_holidays_enabled=False, paid_leave_dates=[]
)


class CalendarSettingRepository:
    def __init__(self, file_path: str | Path | None = None) -> None:
        self._store = JsonStore(file_path or DATA_DIR / "calendar_settings.json")

    def _load(self) -> list[dict]:
        data = self._store.read()
        return data.get("settings", [])

    def _save(self, settings: list[dict]) -> None:
        self._store.write({"settings": settings})

    def get_by_user(self, user_id: str) -> CalendarSetting:
        for s in self._load():
            if s["user_id"] == user_id:
                return CalendarSetting(**{k: v for k, v in s.items() if k != "user_id"})
        return _DEFAULT.model_copy()

    def upsert(self, user_id: str, setting: CalendarSetting) -> CalendarSetting:
        settings = self._load()
        payload = {"user_id": user_id, **setting.model_dump()}
        for i, s in enumerate(settings):
            if s["user_id"] == user_id:
                settings[i] = payload
                self._save(settings)
                return setting
        settings.append(payload)
        self._save(settings)
        return setting
