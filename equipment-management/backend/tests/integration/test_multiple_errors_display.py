"""備品登録における複数エラー同時表示(FR-018)のintegration test(T049)。

quickstart.md シナリオ3に対応: 複数の入力チェック違反が同時に発生した場合、
全てのエラーが1回のレスポンスでまとめて返され、かつ登録前のデータ(空の一覧)が
変更されないことを検証する。
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from src.storage.equipment_repository import EquipmentRepository
from tests.conftest import ADMIN_HEADERS


def test_multiple_validation_errors_are_returned_together_and_no_data_is_written(
    client: TestClient,
) -> None:
    resp = client.post(
        "/api/equipment",
        json={
            "management_number": None,
            "name": None,
            "purchase_date": "2026-08-01",
            "price": 0,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert resp.status_code == 400
    fields = {e["field"] for e in resp.json()["errors"]}
    # 未入力2件(必須チェック)+ 金額0以下(形式チェック)の計3件が一度に検出される(FR-018)
    assert fields == {"management_number", "name", "price"}

    # エラー発生前の状態(データ未登録)が変更されていないこと(FR-017)
    assert EquipmentRepository().list_all() == []


def test_fixing_one_field_and_resubmitting_reports_only_remaining_errors(
    client: TestClient,
) -> None:
    """spec.md エッジケース#8: 入力をやり直した場合、修正済みの項目のエラーは(次のレスポンスで)解除される。"""
    first_resp = client.post(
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
    assert first_resp.status_code == 400
    assert {e["field"] for e in first_resp.json()["errors"]} == {
        "management_number",
        "name",
    }

    second_resp = client.post(
        "/api/equipment",
        json={
            "management_number": "PC-0001",
            "name": None,
            "purchase_date": "2026-08-01",
            "price": 120000,
            "category_id": "cat-pc",
        },
        headers=ADMIN_HEADERS,
    )
    assert second_resp.status_code == 400
    assert {e["field"] for e in second_resp.json()["errors"]} == {"name"}
    assert EquipmentRepository().list_all() == []
