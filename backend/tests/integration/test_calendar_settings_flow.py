"""T073: 統合テスト（稼働日設定変更→タスクの自動算出工数の変化を検証）。"""
from __future__ import annotations

from datetime import date


def test_calendar_setting_change_affects_task_man_days(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})

    # 木曜日〜月曜日（土日を挟む）を予定期間とし、土日を非稼働として設定
    thursday = date(2024, 6, 6)
    monday = date(2024, 6, 10)
    client.put(
        "/api/users/me/calendar-settings",
        json={"weekends_enabled": False, "national_holidays_enabled": True, "paid_leave_dates": []},
    )
    task1 = client.post(
        "/api/tasks",
        json={
            "title": "作業1",
            "start_date_planned": thursday.isoformat(),
            "end_date_planned": monday.isoformat(),
        },
    ).json()
    assert task1["man_days"] == 3  # 木・金・月（土日を除く）

    # 土日を稼働日に変更すると工数（稼働日数）が増える
    client.put(
        "/api/users/me/calendar-settings",
        json={"weekends_enabled": True, "national_holidays_enabled": True, "paid_leave_dates": []},
    )
    task2 = client.post(
        "/api/tasks",
        json={
            "title": "作業2",
            "start_date_planned": thursday.isoformat(),
            "end_date_planned": monday.isoformat(),
        },
    ).json()
    assert task2["man_days"] == 5  # 木・金・土・日・月
