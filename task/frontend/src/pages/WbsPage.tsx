import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../services/apiClient";
import type { Task } from "../services/types";

const DEADLINE_COLOR_STYLE: Record<Task["deadline_color"], string> = {
  red: "#e53935",
  yellow: "#b8860b",
  normal: "#4a90d9",
};

const DAY_WIDTH = 3; // px（線表は1年単位で1日ごとに罫線を引く）
const MONTH_LABELS = [
  "1月", "2月", "3月", "4月", "5月", "6月",
  "7月", "8月", "9月", "10月", "11月", "12月",
];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

function dayOffset(year: number, month0: number): number {
  return Math.floor((Date.UTC(year, month0, 1) - Date.UTC(year, 0, 1)) / 86400000);
}

function computeDepth(task: Task, byId: Map<string, Task>): number {
  let depth = 0;
  let current = task;
  const visited = new Set<string>();
  while (current.parent_id && byId.has(current.parent_id) && !visited.has(current.parent_id)) {
    visited.add(current.parent_id);
    current = byId.get(current.parent_id)!;
    depth += 1;
  }
  return depth;
}

function GanttHeader({ year }: { year: number }) {
  const trackWidth = daysInYear(year) * DAY_WIDTH;
  return (
    <div className="gantt-header" style={{ width: trackWidth }}>
      {MONTH_LABELS.map((label, month0) => (
        <div
          key={label}
          className="gantt-month-tick"
          style={{ left: dayOffset(year, month0) * DAY_WIDTH }}
        >
          {label}
        </div>
      ))}
    </div>
  );
}

function GanttBar({ task, year }: { task: Task; year: number }) {
  const trackWidth = daysInYear(year) * DAY_WIDTH;
  const trackStyle = {
    width: trackWidth,
    backgroundSize: `${DAY_WIDTH}px 100%`,
  };

  if (!task.start_date_planned || !task.end_date_planned) {
    return <div className="gantt-bar-track" style={trackStyle} />;
  }

  const rangeStart = Date.UTC(year, 0, 1);
  const rangeEnd = Date.UTC(year, 11, 31, 23, 59, 59);
  const start = Math.max(new Date(task.start_date_planned).getTime(), rangeStart);
  const end = Math.min(new Date(task.end_date_planned).getTime(), rangeEnd);
  if (end < start) {
    return <div className="gantt-bar-track" style={trackStyle} />;
  }

  const total = rangeEnd - rangeStart;
  const leftPct = ((start - rangeStart) / total) * 100;
  const widthPct = Math.max(((end - start) / total) * 100, 0.3);

  return (
    <div className="gantt-bar-track" style={trackStyle}>
      <div
        className="gantt-bar"
        style={{
          marginLeft: `${leftPct}%`,
          width: `${widthPct}%`,
          backgroundColor: DEADLINE_COLOR_STYLE[task.deadline_color],
        }}
        title={`${task.start_date_planned} 〜 ${task.end_date_planned}（${task.man_days ?? "-"}人日）`}
      />
    </div>
  );
}

export default function WbsPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  const loadTasks = useCallback(async () => {
    const result = await apiClient.get<Task[]>("/api/wbs");
    setTasks(result);
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function handleExport() {
    const resp = await fetch(`http://localhost:8000/api/wbs/export?year=${year}`, {
      credentials: "include",
    });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wbs.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  }

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const yearOptions = useMemo(
    () => Array.from({ length: 5 }, (_, i) => currentYear - 1 + i),
    [currentYear]
  );

  return (
    <div className="page">
      <h1>WBS</h1>
      <div className="wbs-toolbar">
        <label htmlFor="wbs-year">
          線表の対象年
          <select id="wbs-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}年
              </option>
            ))}
          </select>
        </label>
        <button className="btn-primary" onClick={handleExport}>
          Excelエクスポート
        </button>
      </div>

      <div className="wbs-table-wrapper">
        <table className="wbs-table">
          <thead>
            <tr>
              <th>タスクID</th>
              <th>優先度</th>
              <th>タスク名</th>
              <th>工数(人日)</th>
              <th>開始予定日</th>
              <th>完了予定日</th>
              <th>開始日(実績)</th>
              <th>完了日(実績)</th>
              <th className="wbs-gantt-cell">
                <GanttHeader year={year} />
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <td>{task.id}</td>
                <td>{task.priority}</td>
                <td style={{ paddingLeft: `${computeDepth(task, byId) * 16 + 8}px` }}>
                  {task.title}
                </td>
                <td>{task.man_days ?? "-"}</td>
                <td style={{ color: DEADLINE_COLOR_STYLE[task.deadline_color] }}>
                  {task.start_date_planned ?? "-"}
                </td>
                <td style={{ color: DEADLINE_COLOR_STYLE[task.deadline_color] }}>
                  {task.end_date_planned ?? "-"}
                </td>
                <td>{task.start_date_actual ?? "-"}</td>
                <td>{task.end_date_actual ?? "-"}</td>
                <td className="wbs-gantt-cell">
                  <GanttBar task={task} year={year} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

