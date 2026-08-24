"""貸出処理中のシステムエラー発生時の挙動を検証するintegration test(T048、FR-016シナリオ2)。

書き込み順序: EqStore(equipment.json)→LendStore(lending_records.json)。
(1) EqStore書き込み失敗時は在庫状態が`lent`に更新されず貸与記録も作成されないこと(FR-017)。
(2) EqStore書き込み成功後にLendStore書き込みが失敗した場合は500エラーとなり、
    在庫状態`lent`のみ更新済みで対応する貸与記録が存在しない不整合が生じても、
    次回同一備品への貸出試行はEqStore状態確認(FR-007)により409で拒否され、
    二重貸出には至らないことを検証する。
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from src.main import app
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository
from tests.conftest import ADMIN_HEADERS

EQUIPMENT_PAYLOAD = {
    "management_number": "PC-0001",
    "name": "ノートPC",
    "purchase_date": "2026-08-01",
    "price": 120000,
    "category_id": "cat-pc",
}

LENDING_PAYLOAD = {
    "employee_number": "E0001",
    "lending_date": "2026-08-20",
    "return_due_date": "2026-08-27",
}


@pytest.fixture()
def no_raise_client() -> TestClient:
    """未処理例外時も実際のHTTPレスポンス(500)を検証するため、例外の再送出を無効化したクライアント。"""
    return TestClient(app, raise_server_exceptions=False)


def _register_equipment(client: TestClient) -> str:
    resp = client.post("/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS)
    return resp.json()["id"]


def test_equipment_write_failure_keeps_status_available_and_creates_no_record(
    client: TestClient, no_raise_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    equipment_id = _register_equipment(client)

    def _raise_update(self, equipment):  # noqa: ANN001
        raise OSError("simulated disk failure")

    monkeypatch.setattr(EquipmentRepository, "update", _raise_update)

    resp = no_raise_client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 500
    assert resp.json()["errors"][0]["field"] is None

    monkeypatch.undo()
    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "available"
    assert LendingRepository().find_unreturned_by_equipment_id(equipment_id) is None


def test_lending_record_write_failure_after_equipment_updated_returns_500_and_guards_against_double_lending(
    client: TestClient, no_raise_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    equipment_id = _register_equipment(client)

    def _raise_create(self, record):  # noqa: ANN001
        raise OSError("simulated disk failure")

    monkeypatch.setattr(LendingRepository, "create", _raise_create)

    resp = no_raise_client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 500

    monkeypatch.undo()

    # EqStore側のみ更新済みで、対応する貸与記録が存在しない部分反映状態(FR-017の例外)
    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "lent"
    assert LendingRepository().find_unreturned_by_equipment_id(equipment_id) is None

    # 次回同一備品への貸出試行はEqStore状態確認(FR-007)により409で拒否され、二重貸出には至らない
    retry_resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert retry_resp.status_code == 409

    equipment_after_retry = EquipmentRepository().get_by_id(equipment_id)
    assert equipment_after_retry is not None
    assert equipment_after_retry.status == "lent"
    assert LendingRepository().find_unreturned_by_equipment_id(equipment_id) is None
