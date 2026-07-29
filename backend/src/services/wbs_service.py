"""WBS サービス (FR-024, FR-025, FR-027, FR-028, FR-037)。"""
from __future__ import annotations

from datetime import date

from src.models.calendar_setting import CalendarSetting
from src.models.wbs_item import WbsItem, WbsItemInput, WbsItemResponse
from src.services.calendar_service import calculate_end_date
from src.storage.wbs_repository import WbsRepository

YELLOW_THRESHOLD_DAYS = 1


class InvalidManDaysError(Exception):
    """親項目への工数入力、またはゼロ以下の工数入力 (FR-037)。"""


class WbsService:
    def __init__(self, repository: WbsRepository | None = None) -> None:
        self._repo = repository or WbsRepository()

    def create_item(
        self, task_id: str, data: WbsItemInput, calendar_setting: CalendarSetting
    ) -> WbsItem:
        self._validate_man_days(task_id, data.parent_id, data.man_days)
        start = (
            date.fromisoformat(data.start_date_planned)
            if data.start_date_planned
            else date.today()
        )
        end_planned = None
        if data.man_days:
            end_planned = calculate_end_date(start, data.man_days, calendar_setting).isoformat()

        item = WbsItem(
            id=WbsRepository.new_id(),
            task_id=task_id,
            parent_id=data.parent_id,
            title=data.title,
            man_days=data.man_days,
            start_date_planned=start.isoformat(),
            end_date_planned=end_planned,
        )
        return self._repo.create(item)

    def update_item(
        self, item: WbsItem, data: WbsItemInput, calendar_setting: CalendarSetting
    ) -> WbsItem:
        self._validate_man_days(item.task_id, data.parent_id, data.man_days, exclude_id=item.id)
        item.title = data.title
        item.parent_id = data.parent_id
        item.man_days = data.man_days
        start = (
            date.fromisoformat(data.start_date_planned)
            if data.start_date_planned
            else date.today()
        )
        item.start_date_planned = start.isoformat()
        if data.man_days:
            item.end_date_planned = calculate_end_date(
                start, data.man_days, calendar_setting
            ).isoformat()
        else:
            item.end_date_planned = None
        return self._repo.update(item)

    def delete_item(self, item_id: str) -> None:
        self._repo.delete_recursive(item_id)

    def get_item(self, item_id: str) -> WbsItem | None:
        return self._repo.get_by_id(item_id)

    def list_items_for_task(self, task_id: str) -> list[WbsItemResponse]:
        items = self._repo.list_by_task(task_id)
        children_map: dict[str | None, list[WbsItem]] = {}
        for it in items:
            children_map.setdefault(it.parent_id, []).append(it)

        def aggregate(item_id: str) -> float | None:
            children = children_map.get(item_id, [])
            if not children:
                return None  # 葉項目
            total = 0.0
            for c in children:
                total += aggregate(c.id) or c.man_days or 0
            return total

        result: list[WbsItemResponse] = []
        for it in items:
            aggregated = aggregate(it.id)
            result.append(
                WbsItemResponse(
                    id=it.id,
                    task_id=it.task_id,
                    parent_id=it.parent_id,
                    title=it.title,
                    man_days=it.man_days if aggregated is None else None,
                    aggregated_man_days=aggregated,
                    start_date_planned=it.start_date_planned,
                    end_date_planned=it.end_date_planned,
                    deadline_color=self.deadline_color(it.end_date_planned),
                    created_at=it.created_at,
                )
            )
        return result

    def _validate_man_days(
        self,
        task_id: str,
        parent_id: str | None,
        man_days: float | None,
        exclude_id: str | None = None,
    ) -> None:
        if parent_id:
            parent = self._repo.get_by_id(parent_id)
            if parent is not None:
                pass  # 親の存在確認は API 層で行う
        # 親項目（他の項目の parent_id として参照されている項目）に man_days を入力していないか確認する
        existing_items = self._repo.list_by_task(task_id)
        is_parent_of_others = any(
            it.parent_id == exclude_id for it in existing_items if exclude_id is not None
        )
        if is_parent_of_others and man_days is not None:
            raise InvalidManDaysError("親項目には工数を入力できません")
        if man_days is not None and man_days <= 0:
            raise InvalidManDaysError("工数は正の数で指定してください")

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
