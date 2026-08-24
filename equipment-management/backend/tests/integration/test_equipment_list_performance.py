"""GET /api/equipment の性能検証(T070a, SC-004)。

1,000件規模の備品シードデータを投入した状態で、一覧取得の応答時間が3秒以内であることを検証する。
"""
from __future__ import annotations

import time
from pathlib import Path

from fastapi.testclient import TestClient

from src.storage.json_store import JsonStore
from tests.conftest import ADMIN_HEADERS

DATA_DIR = Path(__file__).resolve().parents[2] / "data"

EQUIPMENT_COUNT = 1000
LENT_RATIO = 5  # 5件に1件を貸与中にする


def _seed_large_equipment_dataset() -> None:
    now = "2026-08-01T00:00:00+00:00"
    equipment_items: list[dict] = []
    lending_records: list[dict] = []

    for i in range(EQUIPMENT_COUNT):
        equipment_id = f"eq-perf{i:05d}"
        is_lent = i % LENT_RATIO == 0
        equipment_items.append(
            {
                "id": equipment_id,
                "management_number": f"PERF-{i:05d}",
                "name": f"性能検証用備品{i}",
                "purchase_date": "2026-08-01",
                "price": 10000 + i,
                "category_id": "cat-pc",
                "status": "lent" if is_lent else "available",
                "created_at": now,
                "updated_at": now,
            }
        )
        if is_lent:
            lending_records.append(
                {
                    "id": f"lr-perf{i:05d}",
                    "equipment_id": equipment_id,
                    "employee_number": "E0001",
                    "lending_date": "2026-08-10",
                    "return_due_date": "2026-08-17",
                    "return_date": None,
                    "created_at": now,
                    "updated_at": now,
                }
            )

    JsonStore(DATA_DIR / "equipment.json").write(equipment_items)
    JsonStore(DATA_DIR / "lending_records.json").write(lending_records)


def test_equipment_list_responds_within_3_seconds_for_1000_records(client: TestClient) -> None:
    _seed_large_equipment_dataset()

    start = time.perf_counter()
    response = client.get("/api/equipment", params={"page_size": EQUIPMENT_COUNT}, headers=ADMIN_HEADERS)
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == EQUIPMENT_COUNT
    assert len(body["items"]) == EQUIPMENT_COUNT
    assert elapsed <= 3.0, f"一覧取得が3秒を超過しました: {elapsed:.3f}秒"
