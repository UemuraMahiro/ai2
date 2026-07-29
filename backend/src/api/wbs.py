"""WBS API (FR-024〜028, 037)。

WBS はタスクを最上位の管理単位として階層管理する画面であり、
タスク自体（parent_id）が WBS の階層構造を表す。
"""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query, Response

from src.api.dependencies import get_current_user
from src.models.task import Task
from src.models.user import User
from src.services.excel_export_service import export_wbs_to_xlsx
from src.services.task_service import TaskService

router = APIRouter(prefix="/api/wbs", tags=["wbs"])
_task_service = TaskService()


@router.get("", response_model=list[Task])
def list_wbs(current_user: User = Depends(get_current_user)) -> list[Task]:
    """WBS 画面向け：ログインユーザーの全タスクを階層順に返す (FR-024)。"""
    return _task_service.list_wbs(current_user.id)


@router.get("/export")
def export_wbs(
    year: int | None = Query(default=None, description="線表を描画する年。未指定時は今年"),
    current_user: User = Depends(get_current_user),
) -> Response:
    """WBS 画面の内容（タスク一覧 + 1年分の線表）を Excel (.xlsx) にエクスポートする (FR-026, FR-027, FR-028)。"""
    tasks = _task_service.list_wbs(current_user.id)
    content = export_wbs_to_xlsx(tasks, year or date.today().year)
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="wbs.xlsx"'},
    )

