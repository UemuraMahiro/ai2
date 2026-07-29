"""タスク API (FR-005〜025, 027, 028, 033, 035, 037)。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from src.api.dependencies import get_current_user
from src.api.error_handlers import NotFoundInternalError
from src.models.task import Priority, Task, TaskInput
from src.models.user import User
from src.services.task_service import (
    ForbiddenError,
    ParentForbiddenError,
    ParentNotFoundError,
    TaskService,
)
from src.storage.calendar_setting_repository import CalendarSettingRepository

router = APIRouter(prefix="/api/tasks", tags=["tasks"])
_service = TaskService()
_calendar_repo = CalendarSettingRepository()


def _get_owned_task(task_id: str, owner_id: str) -> Task:
    try:
        task = _service.get_task_for_owner(task_id, owner_id)
    except ForbiddenError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if task is None:
        raise NotFoundInternalError()
    return task


@router.get("", response_model=list[Task])
def list_tasks(
    q: str | None = None,
    task_id: str | None = None,
    completed: bool | None = None,
    priority: Priority | None = None,
    sort: str | None = None,
    current_user: User = Depends(get_current_user),
) -> list[Task]:
    return _service.list_tasks(
        owner_id=current_user.id,
        q=q,
        task_id=task_id,
        completed=completed,
        priority=priority,
        sort=sort,
    )


@router.post("", status_code=status.HTTP_201_CREATED, response_model=Task)
def create_task(data: TaskInput, current_user: User = Depends(get_current_user)) -> Task:
    setting = _calendar_repo.get_by_user(current_user.id)
    try:
        task = _service.create_task(current_user.id, data, setting)
    except ParentNotFoundError as exc:
        raise NotFoundInternalError(str(exc)) from exc
    except ParentForbiddenError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    return TaskService.with_progress_display(task)


@router.get("/{task_id}", response_model=Task)
def get_task(task_id: str, current_user: User = Depends(get_current_user)) -> Task:
    return _get_owned_task(task_id, current_user.id)


@router.put("/{task_id}", response_model=Task)
def update_task(
    task_id: str, data: TaskInput, current_user: User = Depends(get_current_user)
) -> Task:
    task = _get_owned_task(task_id, current_user.id)
    setting = _calendar_repo.get_by_user(current_user.id)
    try:
        updated = _service.update_task(task, data, setting)
    except ParentNotFoundError as exc:
        raise NotFoundInternalError(str(exc)) from exc
    except ParentForbiddenError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    return TaskService.with_progress_display(updated)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def delete_task(task_id: str, current_user: User = Depends(get_current_user)) -> None:
    _get_owned_task(task_id, current_user.id)
    _service.delete_task(task_id)


@router.patch("/{task_id}/completion", response_model=Task)
def set_completion(
    task_id: str, payload: dict, current_user: User = Depends(get_current_user)
) -> Task:
    task = _get_owned_task(task_id, current_user.id)
    completed = bool(payload.get("completed"))
    updated = _service.set_completion(task, completed)
    return TaskService.with_progress_display(updated)
