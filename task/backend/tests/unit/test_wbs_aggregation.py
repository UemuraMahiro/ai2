"""T058: タスク階層の工数自動算出・parent_id バリデーションのユニットテスト (FR-024, FR-025, FR-037)。"""
from __future__ import annotations

from datetime import date

import pytest

from src.models.calendar_setting import CalendarSetting
from src.models.task import TaskInput
from src.services.task_service import ParentForbiddenError, ParentNotFoundError, TaskService
from src.storage.task_repository import TaskRepository


def _setting() -> CalendarSetting:
    return CalendarSetting(weekends_enabled=True, national_holidays_enabled=False)


def test_man_days_computed_from_dates(tmp_path):
    service = TaskService(TaskRepository(tmp_path / "tasks.json"))
    start = date(2024, 6, 6)
    end = date(2024, 6, 8)
    task = service.create_task(
        "owner-1",
        TaskInput(
            title="作業",
            start_date_planned=start.isoformat(),
            end_date_planned=end.isoformat(),
        ),
        _setting(),
    )
    assert task.man_days == 3.0


def test_man_days_none_when_dates_missing(tmp_path):
    service = TaskService(TaskRepository(tmp_path / "tasks.json"))
    task = service.create_task("owner-1", TaskInput(title="作業"), _setting())
    assert task.man_days is None


def test_parent_id_nonexistent_raises(tmp_path):
    service = TaskService(TaskRepository(tmp_path / "tasks.json"))
    with pytest.raises(ParentNotFoundError):
        service.create_task(
            "owner-1", TaskInput(title="子", parent_id="nonexistent-id"), _setting()
        )


def test_parent_id_other_owner_raises(tmp_path):
    service = TaskService(TaskRepository(tmp_path / "tasks.json"))
    parent = service.create_task("owner-1", TaskInput(title="親"), _setting())
    with pytest.raises(ParentForbiddenError):
        service.create_task("owner-2", TaskInput(title="子", parent_id=parent.id), _setting())


def test_list_wbs_orders_parent_before_children(tmp_path):
    service = TaskService(TaskRepository(tmp_path / "tasks.json"))
    parent = service.create_task("owner-1", TaskInput(title="親"), _setting())
    child = service.create_task(
        "owner-1", TaskInput(title="子", parent_id=parent.id), _setting()
    )
    ordered = service.list_wbs("owner-1")
    ids = [t.id for t in ordered]
    assert ids.index(parent.id) < ids.index(child.id)
