"""T032: タスクバリデーションのユニットテスト (FR-005, FR-006, FR-011, FR-023, FR-035)。"""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from src.models.task import Priority, TaskInput


def test_title_blank_rejected():
    with pytest.raises(ValidationError):
        TaskInput(title="   ")


def test_title_empty_string_rejected():
    with pytest.raises(ValidationError):
        TaskInput(title="")


def test_description_over_1000_chars_rejected():
    with pytest.raises(ValidationError):
        TaskInput(title="タスク", description="a" * 1001)


def test_description_none_and_empty_allowed():
    assert TaskInput(title="タスク", description=None).description is None
    assert TaskInput(title="タスク", description="").description == ""


def test_default_priority_is_medium():
    task = TaskInput(title="タスク")
    assert task.priority == Priority.medium


def test_start_after_end_date_rejected():
    with pytest.raises(ValidationError):
        TaskInput(
            title="タスク",
            start_date_planned="2026-08-01",
            end_date_planned="2026-07-01",
        )


def test_start_equal_end_date_allowed():
    task = TaskInput(
        title="タスク",
        start_date_planned="2026-07-01",
        end_date_planned="2026-07-01",
    )
    assert task.start_date_planned == task.end_date_planned
