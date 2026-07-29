"""タスクサービス (FR-005〜007, 009〜023, 024, 025, 027, 028, 035, 037)。"""
from __future__ import annotations

from datetime import date, datetime, timezone

from src.models.calendar_setting import CalendarSetting
from src.models.task import Priority, ProgressDisplay, Task, TaskInput
from src.services.calendar_service import calculate_man_days
from src.storage.task_repository import TaskRepository

_PRIORITY_ORDER = {Priority.high: 0, Priority.medium: 1, Priority.low: 2}
YELLOW_THRESHOLD_DAYS = 1


class ForbiddenError(Exception):
    """他ユーザーのタスクへのアクセス (FR-020)。"""


class ParentNotFoundError(Exception):
    """存在しない parent_id を指定した場合 (FR-022 内部処理エラー相当)。"""


class ParentForbiddenError(Exception):
    """他ユーザーのタスクを parent_id に指定した場合 (FR-020)。"""


class TaskService:
    def __init__(self, repository: TaskRepository | None = None) -> None:
        self._repo = repository or TaskRepository()

    def _validate_parent(self, owner_id: str, parent_id: str | None, exclude_id: str | None = None) -> None:
        if not parent_id:
            return
        if parent_id == exclude_id:
            raise ParentNotFoundError("自分自身を親には指定できません")
        parent = self._repo.get_by_id(parent_id)
        if parent is None:
            raise ParentNotFoundError("指定された親タスクが存在しません")
        if parent.owner_id != owner_id:
            raise ParentForbiddenError("他ユーザーのタスクを親に指定することはできません")

    def create_task(self, owner_id: str, data: TaskInput, calendar_setting: CalendarSetting) -> Task:
        self._validate_parent(owner_id, data.parent_id)
        completed = bool(data.end_date_actual)
        task = Task(
            id=TaskRepository.new_id(),
            owner_id=owner_id,
            title=data.title,
            description=data.description,
            priority=data.priority,
            start_date_planned=data.start_date_planned,
            end_date_planned=data.end_date_planned,
            start_date_actual=data.start_date_actual,
            end_date_actual=data.end_date_actual,
            completed=completed,
            parent_id=data.parent_id,
        )
        task.man_days = self.compute_man_days(task, calendar_setting)
        task.deadline_color = self.deadline_color(task.end_date_planned)
        return self._repo.create(task)

    def get_task_or_none(self, task_id: str) -> Task | None:
        return self._repo.get_by_id(task_id)

    def get_task_for_owner(self, task_id: str, owner_id: str) -> Task | None:
        """存在確認と所有者チェックを行う。存在しない場合は None、他人のものは ForbiddenError。"""
        task = self._repo.get_by_id(task_id)
        if task is None:
            return None
        if task.owner_id != owner_id:
            raise ForbiddenError("他ユーザーのタスクにはアクセスできません")
        return self.with_progress_display(task)

    def update_task(
        self, task: Task, data: TaskInput, calendar_setting: CalendarSetting
    ) -> Task:
        self._validate_parent(task.owner_id, data.parent_id, exclude_id=task.id)
        task.title = data.title
        task.description = data.description
        task.priority = data.priority
        task.start_date_planned = data.start_date_planned
        task.end_date_planned = data.end_date_planned
        task.start_date_actual = data.start_date_actual
        task.end_date_actual = data.end_date_actual
        task.parent_id = data.parent_id
        if data.end_date_actual:
            task.completed = True
        task.man_days = self.compute_man_days(task, calendar_setting)
        task.deadline_color = self.deadline_color(task.end_date_planned)
        return self._repo.update(task)

    def delete_task(self, task_id: str) -> None:
        """タスク削除。WBS 上の子タスクがある場合は再帰的に削除する。"""
        all_tasks = self._repo.list_all()
        children = [t.id for t in all_tasks if t.parent_id == task_id]
        for child_id in children:
            self.delete_task(child_id)
        self._repo.delete(task_id)

    def set_completion(self, task: Task, completed: bool) -> Task:
        """チェックボックスによる完了状態変更 (FR-007, FR-033)。"""
        task.completed = completed
        if completed:
            if not task.end_date_actual:
                task.end_date_actual = date.today().isoformat()
            # 既存の end_date_actual がある場合は上書きしない (FR-033)
        return self._repo.update(task)

    def list_tasks(
        self,
        owner_id: str,
        q: str | None = None,
        task_id: str | None = None,
        completed: bool | None = None,
        priority: Priority | None = None,
        sort: str | None = None,
    ) -> list[Task]:
        tasks = self._repo.list_by_owner(owner_id)

        if q:
            tasks = [t for t in tasks if q in t.title]
        if task_id:
            tasks = [t for t in tasks if task_id in t.id]
        if completed is not None:
            tasks = [t for t in tasks if t.completed == completed]
        if priority is not None:
            tasks = [t for t in tasks if t.priority == priority]
        if sort == "priority":
            tasks = sorted(tasks, key=lambda t: _PRIORITY_ORDER[t.priority])

        return [self.with_progress_display(t) for t in tasks]

    def list_wbs(self, owner_id: str) -> list[Task]:
        """WBS 画面向け：タスクを階層順（親→子、深さ優先）に並べて返す (FR-024)。"""
        tasks = self._repo.list_by_owner(owner_id)
        by_parent: dict[str | None, list[Task]] = {}
        for t in tasks:
            by_parent.setdefault(t.parent_id, []).append(t)
        for children in by_parent.values():
            children.sort(key=lambda t: t.created_at)

        ordered: list[Task] = []

        def visit(parent_id: str | None) -> None:
            for t in by_parent.get(parent_id, []):
                ordered.append(self.with_progress_display(t))
                visit(t.id)

        visit(None)
        return ordered

    @staticmethod
    def compute_man_days(task: Task, calendar_setting: CalendarSetting) -> float | None:
        """工数（人日）を開始予定日・終了予定日（完了予定日）から自動算出する。"""
        if not task.start_date_planned or not task.end_date_planned:
            return None
        start = date.fromisoformat(task.start_date_planned)
        end = date.fromisoformat(task.end_date_planned)
        return calculate_man_days(start, end, calendar_setting)

    @staticmethod
    def deadline_color(end_date_planned: str | None) -> str:
        """期限色分けロジック (FR-027 黄, FR-028 赤)。"""
        if not end_date_planned:
            return "normal"
        end = date.fromisoformat(end_date_planned)
        today = date.today()
        diff = (end - today).days
        if diff < 0:
            return "red"
        if diff <= YELLOW_THRESHOLD_DAYS:
            return "yellow"
        return "normal"

    @staticmethod
    def with_progress_display(task: Task) -> Task:
        task.progress_display = TaskService.compute_progress_display(task)
        return task

    @staticmethod
    def compute_progress_display(task: Task) -> ProgressDisplay | None:
        """進捗表示ロジック (FR-013, SC-007)。"""
        if not task.completed or not task.end_date_actual or not task.end_date_planned:
            return None
        actual = date.fromisoformat(task.end_date_actual)
        planned = date.fromisoformat(task.end_date_planned)
        diff = (actual - planned).days
        if diff > 0:
            return ProgressDisplay(label=f"{diff}日遅れ", color="red")
        if diff < 0:
            return ProgressDisplay(label=f"{-diff}日巻き", color="green")
        return ProgressDisplay(label="計画通り", color="normal")
