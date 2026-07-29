"""稼働日計算サービス (FR-025, FR-029, FR-030, FR-034)。"""
from __future__ import annotations

from datetime import date, timedelta

import jpholiday

from src.models.calendar_setting import CalendarSetting

MAX_DAYS_MULTIPLIER = 365


class WorkdayCalculationWarning(Exception):
    """全日が非稼働で稼働日数を算出できない場合の警告 (Edge Case)。"""


def is_workday(target: date, setting: CalendarSetting) -> bool:
    if not setting.weekends_enabled and target.weekday() in (5, 6):
        return False
    if not setting.national_holidays_enabled and jpholiday.is_holiday(target):
        return False
    if target.isoformat() in setting.paid_leave_dates:
        return False
    return True


def calculate_end_date(
    start: date,
    man_days: float,
    setting: CalendarSetting,
    max_iterations: int | None = None,
) -> date:
    """開始日と工数（人日）から、稼働日ベースの終了予定日を算出する (FR-025)。

    無限ループ防止のため、最大 man_days * 365 日（既定）で打ち切り警告を送出する（Edge Case）。
    `max_iterations` はテスト等での上限上書き用。
    """
    remaining = man_days
    current = start
    if max_iterations is None:
        max_iterations = max(int(man_days * MAX_DAYS_MULTIPLIER), MAX_DAYS_MULTIPLIER)
    iterations = 0

    while remaining > 0:
        if iterations >= max_iterations:
            raise WorkdayCalculationWarning(
                "稼働日が算出できません。カレンダー設定を確認してください。"
            )
        if is_workday(current, setting):
            remaining -= 1
            if remaining <= 0:
                return current
        current += timedelta(days=1)
        iterations += 1
    return current


def calculate_man_days(start: date, end: date, setting: CalendarSetting) -> float:
    """開始予定日・終了予定日（完了予定日）から、稼働日ベースの工数（人日）を逆算する。

    calculate_end_date の逆方向の計算。稼働日設定（土日・国民の祝日・有給）に基づき、
    start〜end（両端を含む）の稼働日数をカウントする。end が start より前の場合は 0.0 を返す。
    """
    if end < start:
        return 0.0
    count = 0
    current = start
    while current <= end:
        if is_workday(current, setting):
            count += 1
        current += timedelta(days=1)
    return float(count)
