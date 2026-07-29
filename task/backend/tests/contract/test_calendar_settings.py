"""T071: 契約テスト GET/PUT /api/users/me/calendar-settings (FR-029, FR-030, FR-034)。"""
from __future__ import annotations


def test_get_default_calendar_settings(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.get("/api/users/me/calendar-settings")
    assert resp.status_code == 200
    body = resp.json()
    assert body["weekends_enabled"] is False
    assert body["national_holidays_enabled"] is False
    assert body["paid_leave_dates"] == []


def test_update_calendar_settings(client):
    client.post("/api/auth/signup", json={"username": "alice123", "password": "password123"})
    resp = client.put(
        "/api/users/me/calendar-settings",
        json={
            "weekends_enabled": True,
            "national_holidays_enabled": False,
            "paid_leave_dates": ["2026-07-20", "2026-07-20"],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["weekends_enabled"] is True
    assert body["paid_leave_dates"] == ["2026-07-20"]  # 重複排除 (FR-030)
