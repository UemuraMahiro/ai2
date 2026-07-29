"""T072: 稼働日計算のユニットテスト (FR-025, FR-029, FR-030, FR-034, SC-009)。"""
from __future__ import annotations

from datetime import date

import pytest

from src.models.calendar_setting import CalendarSetting
from src.services.calendar_service import (
    WorkdayCalculationWarning,
    calculate_end_date,
    is_workday,
)


def test_weekends_excluded_by_default():
    setting = CalendarSetting(
        weekends_enabled=False, national_holidays_enabled=True, paid_leave_dates=[]
    )
    start = date(2024, 6, 6)  # 木曜
    end = calculate_end_date(start, 3, setting)
    assert end == date(2024, 6, 10)  # 木・金・(土日skip)・月


def test_weekends_enabled_counts_all_days():
    setting = CalendarSetting(
        weekends_enabled=True, national_holidays_enabled=True, paid_leave_dates=[]
    )
    start = date(2024, 6, 6)  # 木曜
    end = calculate_end_date(start, 3, setting)
    assert end == date(2024, 6, 8)  # 木・金・土（土日も稼働）


def test_national_holiday_excluded_when_disabled():
    setting = CalendarSetting(
        weekends_enabled=True, national_holidays_enabled=False, paid_leave_dates=[]
    )
    start = date(2024, 12, 31)
    end = calculate_end_date(start, 2, setting)
    assert end == date(2025, 1, 2)  # 12/31, (1/1元日skip), 1/2


def test_national_holiday_counted_when_enabled():
    setting = CalendarSetting(
        weekends_enabled=True, national_holidays_enabled=True, paid_leave_dates=[]
    )
    start = date(2024, 12, 31)
    end = calculate_end_date(start, 2, setting)
    assert end == date(2025, 1, 1)


def test_paid_leave_dates_excluded():
    setting = CalendarSetting(
        weekends_enabled=True,
        national_holidays_enabled=True,
        paid_leave_dates=["2024-06-05"],
    )
    start = date(2024, 6, 4)
    end = calculate_end_date(start, 2, setting)
    assert end == date(2024, 6, 6)


def test_weekends_and_holidays_independent_combination():
    """土日は稼働・祝日は非稼働、という組み合わせが可能であること (FR-034)。"""
    setting = CalendarSetting(
        weekends_enabled=True, national_holidays_enabled=False, paid_leave_dates=[]
    )
    assert is_workday(date(2024, 6, 8), setting) is True  # 土曜だが稼働
    assert is_workday(date(2025, 1, 1), setting) is False  # 元日は非稼働


def test_all_days_non_workable_raises_warning():
    """全日が非稼働で稼働日が算出できない場合に警告を送出する（無限ループ防止）。"""
    setting = CalendarSetting(
        weekends_enabled=False, national_holidays_enabled=False, paid_leave_dates=[]
    )
    with pytest.raises(WorkdayCalculationWarning):
        # max_iterations を小さくして「稼働日が全く見つからない」状態を模擬する
        calculate_end_date(date(2024, 6, 3), 1, setting, max_iterations=0)
