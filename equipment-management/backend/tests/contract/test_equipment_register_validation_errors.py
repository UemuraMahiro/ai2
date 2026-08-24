"""備品登録における複数入力チェック違反の同時検出(FR-018)のcontract test(T044)。

spec.md 受入シナリオ(ユーザーストーリー3 #1,3,4,6,7,8,9 / ユーザーストーリー4 #4)に対応し、
複数の入力チェック違反が同一操作で発生した場合に、検出された全エラーが一度に返されることを検証する。
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_HEADERS


def test_register_missing_management_number_and_name_returns_both_errors(
    client: TestClient,
) -> None:
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": None,
            "name": None,
            "purchase_date": "2026-08-01",
            "price": 120000,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    fields = {e["field"] for e in errors}
    assert fields == {"management_number", "name"}


def test_register_name_too_long_and_non_positive_price_returns_both_errors(
    client: TestClient,
) -> None:
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": "PC-0002",
            "name": "あ" * 51,
            "purchase_date": "2026-08-01",
            "price": 0,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    fields = {e["field"] for e in errors}
    assert fields == {"name", "price"}


def test_register_missing_category_and_invalid_purchase_date_returns_both_errors(
    client: TestClient,
) -> None:
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": "PC-0003",
            "name": "ノートPC",
            "purchase_date": "2026/08/01",
            "price": 120000,
            "category_id": None,
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    fields = {e["field"] for e in errors}
    assert fields == {"category_id", "purchase_date"}


def test_register_all_required_fields_missing_returns_all_errors_at_once(
    client: TestClient,
) -> None:
    resp = client.post("/api/equipment", json={}, headers=ADMIN_HEADERS)
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    fields = {e["field"] for e in errors}
    assert fields == {"management_number", "name", "category_id", "price", "purchase_date"}
    # 未入力の場合は必須チェックのメッセージであり、形式チェックのメッセージと混同しないこと
    messages = {e["field"]: e["message"] for e in errors}
    assert messages["price"] == "金額を入力してください"
    assert messages["purchase_date"] == "購入日を入力してください"


def test_register_zero_price_reports_format_message_not_required_message(
    client: TestClient,
) -> None:
    """金額が入力されているが0以下の場合、必須チェックではなく形式チェックのメッセージを返す(T046)。"""
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": "PC-0004",
            "name": "ノートPC",
            "purchase_date": "2026-08-01",
            "price": 0,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    price_errors = [e for e in errors if e["field"] == "price"]
    assert len(price_errors) == 1
    assert price_errors[0]["message"] == "金額は0より大きい数値を入力してください"


def test_register_malformed_purchase_date_reports_format_message_not_required_message(
    client: TestClient,
) -> None:
    """購入日が入力されているが形式不正の場合、必須チェックではなく形式チェックのメッセージを返す(T046)。"""
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": "PC-0005",
            "name": "ノートPC",
            "purchase_date": "2026/08/01",
            "price": 120000,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    errors = resp.json()["errors"]
    date_errors = [e for e in errors if e["field"] == "purchase_date"]
    assert len(date_errors) == 1
    assert date_errors[0]["message"] == "購入日は正しい日付形式(YYYY-MM-DD)で入力してください"
