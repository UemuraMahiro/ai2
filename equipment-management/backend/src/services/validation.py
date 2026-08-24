"""共通バリデーション関数群(必須項目・文字数上限・日付形式・日付前後比較・正の数値チェック)。

各関数はエラーを検出した場合`errors`リストに`FieldError`を追加し`False`を返す。
複数のチェック違反を同時検出するため(FR-018)、例外による早期終了ではなくbool戻り値で呼び出し側に判定させる。
"""
from __future__ import annotations

from datetime import date


class FieldError:
    def __init__(self, field: str | None, message: str) -> None:
        self.field = field
        self.message = message

    def to_dict(self) -> dict[str, str | None]:
        return {"field": self.field, "message": self.message}


class ValidationException(Exception):
    """入力チェック違反をまとめて表現する例外(400 Bad Request)。"""

    def __init__(self, errors: list[FieldError]) -> None:
        self.errors = errors


def require(value: object, field: str, message: str, errors: list[FieldError]) -> bool:
    """必須項目チェック。None・空文字・空白のみは不可。"""
    if value is None or (isinstance(value, str) and value.strip() == ""):
        errors.append(FieldError(field, message))
        return False
    return True


def check_max_length(
    value: str | None, max_length: int, field: str, message: str, errors: list[FieldError]
) -> bool:
    """文字数上限チェック。"""
    if value is not None and len(value) > max_length:
        errors.append(FieldError(field, message))
        return False
    return True


def check_positive_number(
    value: float | int | None, field: str, message: str, errors: list[FieldError]
) -> bool:
    """正の数値チェック(0より大きいこと)。"""
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0:
        errors.append(FieldError(field, message))
        return False
    return True


def parse_date(value: str | None, field: str, message: str, errors: list[FieldError]) -> date | None:
    """ISO 8601日付形式(YYYY-MM-DD)チェック。パース成功時は`date`を返す。"""
    if not value:
        errors.append(FieldError(field, message))
        return None
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        errors.append(FieldError(field, message))
        return None


def check_date_order(
    earlier: date | None,
    later: date | None,
    field: str,
    message: str,
    errors: list[FieldError],
) -> bool:
    """`later >= earlier`であることをチェックする(日付前後比較)。

    いずれかがNone(形式エラーで既に報告済み)の場合は二重報告を避けるためチェックをスキップする。
    """
    if earlier is None or later is None:
        return True
    if later < earlier:
        errors.append(FieldError(field, message))
        return False
    return True
