"""T041: 進捗表示ロジックのユニットテスト (FR-013, SC-007)。"""
from __future__ import annotations

from src.models.task import Task
from src.services.task_service import TaskService


def _task(**overrides) -> Task:
    base = dict(
        id="1",
        owner_id="u1",
        title="t",
        completed=True,
        end_date_planned="2026-07-10",
        end_date_actual="2026-07-10",
    )
    base.update(overrides)
    return Task(**base)


def test_progress_delayed():
    task = _task(end_date_actual="2026-07-13")
    result = TaskService.compute_progress_display(task)
    assert result.label == "3日遅れ"
    assert result.color == "red"


def test_progress_on_time():
    task = _task(end_date_actual="2026-07-10")
    result = TaskService.compute_progress_display(task)
    assert result.label == "計画通り"
    assert result.color == "normal"


def test_progress_ahead():
    task = _task(end_date_actual="2026-07-08")
    result = TaskService.compute_progress_display(task)
    assert result.label == "2日巻き"
    assert result.color == "green"


def test_progress_none_when_not_completed():
    task = _task(completed=False, end_date_actual=None)
    assert TaskService.compute_progress_display(task) is None


def test_progress_none_when_no_end_date_planned():
    task = _task(end_date_planned=None)
    assert TaskService.compute_progress_display(task) is None
