"""Excel エクスポートサービス (FR-026, FR-027, FR-028)。

WBS 画面の表示内容（タスク一覧 + 1年分の線表/ガントチャート）をそのまま
.xlsx として出力する。固定列はタスク一覧テーブルに対応し、以降の列は
選択した年の 1/1〜12/31 を1日単位で並べ、各タスクの予定期間セルを
期限状態の色で塗りつぶすことで画面上のガントバーを再現する。
"""
from __future__ import annotations

import io
from datetime import date, timedelta

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

from src.models.task import Task

_FONT_COLOR_HEX = {
    "red": "FF0000",
    "yellow": "B8860B",
    "normal": "000000",
}

_BAR_FILL_HEX = {
    "red": "FF0000",
    "yellow": "FFC000",
    "normal": "4A90D9",
}

_PRIORITY_LABEL = {
    "high": "高",
    "medium": "中",
    "low": "低",
}

INDENT_UNIT = "    "

_FIXED_HEADERS = [
    "タスクID",
    "優先度",
    "タスク名",
    "工数（人日）",
    "開始予定日",
    "完了予定日",
    "開始日(実績)",
    "完了日(実績)",
]


def export_wbs_to_xlsx(tasks: list[Task], year: int) -> bytes:
    """WBS（タスク階層 + 1年分の線表）を .xlsx に変換する (US6#7)。"""
    wb = Workbook()
    ws = wb.active
    ws.title = "WBS"

    start_of_year = date(year, 1, 1)
    end_of_year = date(year, 12, 31)
    day_count = (end_of_year - start_of_year).days + 1
    day_list = [start_of_year + timedelta(days=i) for i in range(day_count)]

    ws.append(_FIXED_HEADERS + [d.strftime("%m/%d") for d in day_list])

    by_id = {t.id: t for t in tasks}

    def depth(task: Task) -> int:
        d = 0
        current = task
        while current.parent_id and current.parent_id in by_id:
            current = by_id[current.parent_id]
            d += 1
        return d

    fixed_col_count = len(_FIXED_HEADERS)

    for task in tasks:
        indent = INDENT_UNIT * depth(task)
        row = [
            task.id,
            _PRIORITY_LABEL.get(task.priority, task.priority),
            f"{indent}{task.title}",
            task.man_days,
            task.start_date_planned,
            task.end_date_planned,
            task.start_date_actual,
            task.end_date_actual,
        ]
        ws.append(row)
        r = ws.max_row
        font_color = _FONT_COLOR_HEX.get(task.deadline_color, "000000")
        for col in range(1, fixed_col_count + 1):
            ws.cell(row=r, column=col).font = Font(color=font_color)

        if task.start_date_planned and task.end_date_planned:
            start_d = date.fromisoformat(task.start_date_planned)
            end_d = date.fromisoformat(task.end_date_planned)
            fill_hex = _BAR_FILL_HEX.get(task.deadline_color, "4A90D9")
            fill = PatternFill(start_color=fill_hex, end_color=fill_hex, fill_type="solid")
            for i, d in enumerate(day_list):
                if start_d <= d <= end_d:
                    ws.cell(row=r, column=fixed_col_count + 1 + i).fill = fill

    for col in range(1, fixed_col_count + 1):
        ws.column_dimensions[get_column_letter(col)].width = 14
    for col in range(fixed_col_count + 1, fixed_col_count + 1 + day_count):
        ws.column_dimensions[get_column_letter(col)].width = 2.6

    ws.freeze_panes = ws.cell(row=2, column=fixed_col_count + 1)

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
