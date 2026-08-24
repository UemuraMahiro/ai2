"""返却処理中のシステムエラー発生時の挙動を検証するintegration test(T054、FR-016シナリオ3)。

書き込み順序: EqStore(equipment.json)→LendStore(lending_records.json)。
(1) EqStore書き込み失敗時は在庫状態が`available`に更新されず貸与記録の返却日も記録されないこと(FR-017)。
(2) EqStore書き込み成功後にLendStore書き込みが失敗した場合は500エラーとなり、
    在庫状態`available`のみ更新済みで対応する貸与記録に返却日が記録されない不整合が生じても、
    当該備品への再貸出試行はLendStore未返却記録確認(二重ガード)により409でブロックされ、
    意図しない二重貸出には至らないことを検証する。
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

RETURN_PAYLOAD = {"return_date": "2026-08-25"}


@pytest.fixture()
def no_raise_client() -> TestClient:
    """未処理例外時も実際のHTTPレスポンス(500)を検証するため、例外の再送出を無効化したクライアント。"""
    return TestClient(app, raise_server_exceptions=False)


def _register_and_lend(client: TestClient) -> str:
    equipment_id = client.post(
        "/api/equipment", json=EQUIPMENT_PAYLOAD, headers=ADMIN_HEADERS
    ).json()["id"]
    client.post(f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS)
    return equipment_id


def test_equipment_write_failure_keeps_status_lent_and_leaves_record_unreturned(
    client: TestClient, no_raise_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    equipment_id = _register_and_lend(client)

    def _raise_update(self, equipment):  # noqa: ANN001
        raise OSError("simulated disk failure")

    monkeypatch.setattr(EquipmentRepository, "update", _raise_update)

    resp = no_raise_client.post(
        f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 500
    assert resp.json()["errors"][0]["field"] is None

    monkeypatch.undo()
    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "lent"
    record = LendingRepository().find_unreturned_by_equipment_id(equipment_id)
    assert record is not None
    assert record.return_date is None


def test_lending_record_write_failure_after_equipment_updated_returns_500_and_guards_against_double_lending(
    client: TestClient, no_raise_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    equipment_id = _register_and_lend(client)

    def _raise_update(self, record):  # noqa: ANN001
        raise OSError("simulated disk failure")

    monkeypatch.setattr(LendingRepository, "update", _raise_update)

    resp = no_raise_client.post(
        f"/api/equipment/{equipment_id}/return", json=RETURN_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert resp.status_code == 500

    monkeypatch.undo()

    # EqStore側のみavailableに更新済みで、対応する貸与記録には返却日が記録されない不整合状態
    equipment = EquipmentRepository().get_by_id(equipment_id)
    assert equipment is not None
    assert equipment.status == "available"
    record = LendingRepository().find_unreturned_by_equipment_id(equipment_id)
    assert record is not None
    assert record.return_date is None

    # 当該備品への再貸出試行はLendStore未返却記録確認(二重ガード)により409でブロックされる
    retry_resp = client.post(
        f"/api/equipment/{equipment_id}/lending", json=LENDING_PAYLOAD, headers=ADMIN_HEADERS
    )
    assert retry_resp.status_code == 409

    equipment_after_retry = EquipmentRepository().get_by_id(equipment_id)
    assert equipment_after_retry is not None
    assert equipment_after_retry.status == "available"
