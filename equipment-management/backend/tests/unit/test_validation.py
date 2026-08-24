"""validation.py共通関数群のunit test(T043、必須・文字数・日付・金額)。"""
from __future__ import annotations

from datetime import date

from src.services.validation import (
    FieldError,
    check_date_order,
    check_max_length,
    check_positive_number,
    parse_date,
    require,
)


def test_require_detects_none_and_blank() -> None:
    errors: list[FieldError] = []
    assert require(None, "f", "必須です", errors) is False
    assert require("   ", "f", "必須です", errors) is False
    assert require("value", "f", "必須です", errors) is True
    assert len(errors) == 2


def test_check_max_length_detects_overflow() -> None:
    errors: list[FieldError] = []
    assert check_max_length("12345", 5, "f", "長すぎます", errors) is True
    assert check_max_length("123456", 5, "f", "長すぎます", errors) is False
    assert len(errors) == 1


def test_check_positive_number_rejects_non_positive_and_non_numeric() -> None:
    errors: list[FieldError] = []
    assert check_positive_number(100, "f", "正の数値が必要です", errors) is True
    assert check_positive_number(0, "f", "正の数値が必要です", errors) is False
    assert check_positive_number(-1, "f", "正の数値が必要です", errors) is False
    assert check_positive_number(None, "f", "正の数値が必要です", errors) is False
    assert check_positive_number(True, "f", "正の数値が必要です", errors) is False
    assert len(errors) == 4


def test_parse_date_accepts_iso_format_and_rejects_others() -> None:
    errors: list[FieldError] = []
    assert parse_date("2026-08-20", "f", "日付形式エラー", errors) == date(2026, 8, 20)
    assert parse_date("2026/08/20", "f", "日付形式エラー", errors) is None
    assert parse_date(None, "f", "日付形式エラー", errors) is None
    assert parse_date("", "f", "日付形式エラー", errors) is None
    assert len(errors) == 3


def test_check_date_order_requires_later_not_before_earlier() -> None:
    errors: list[FieldError] = []
    assert check_date_order(date(2026, 8, 20), date(2026, 8, 27), "f", "順序エラー", errors) is True
    assert check_date_order(date(2026, 8, 20), date(2026, 8, 20), "f", "順序エラー", errors) is True
    assert check_date_order(date(2026, 8, 20), date(2026, 8, 1), "f", "順序エラー", errors) is False
    assert len(errors) == 1


def test_check_date_order_skips_when_either_is_none() -> None:
    """日付形式エラーで既にNoneが報告済みの場合は二重報告を避ける。"""
    errors: list[FieldError] = []
    assert check_date_order(None, date(2026, 8, 20), "f", "順序エラー", errors) is True
    assert check_date_order(date(2026, 8, 20), None, "f", "順序エラー", errors) is True
    assert len(errors) == 0
