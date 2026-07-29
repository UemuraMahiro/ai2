"""T059: WBS（タスク）期限色分けロジックのユニットテスト (FR-027, FR-028)。"""
from __future__ import annotations

from datetime import date, timedelta

from src.services.task_service import TaskService


def test_deadline_color_red_when_overdue():
    overdue = (date.today() - timedelta(days=1)).isoformat()
    assert TaskService.deadline_color(overdue) == "red"


def test_deadline_color_yellow_when_due_today():
    today = date.today().isoformat()
    assert TaskService.deadline_color(today) == "yellow"


def test_deadline_color_yellow_when_due_tomorrow():
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    assert TaskService.deadline_color(tomorrow) == "yellow"


def test_deadline_color_normal_when_ample_time():
    future = (date.today() + timedelta(days=10)).isoformat()
    assert TaskService.deadline_color(future) == "normal"


def test_deadline_color_normal_when_unset():
    assert TaskService.deadline_color(None) == "normal"
