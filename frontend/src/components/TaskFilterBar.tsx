import type { Priority } from "../services/types";

export interface TaskFilters {
  q: string;
  completed: boolean | null;
  priority: Priority | null;
  sort: "priority" | null;
}

interface TaskFilterBarProps {
  filters: TaskFilters;
  onChange: (filters: TaskFilters) => void;
}

export default function TaskFilterBar({ filters, onChange }: TaskFilterBarProps) {
  return (
    <div className="task-filter-bar">
      <input
        aria-label="キーワード検索"
        placeholder="タスク名で検索"
        value={filters.q}
        onChange={(e) => onChange({ ...filters, q: e.target.value })}
      />
      <select
        aria-label="完了状態フィルタ"
        value={filters.completed === null ? "" : String(filters.completed)}
        onChange={(e) =>
          onChange({
            ...filters,
            completed: e.target.value === "" ? null : e.target.value === "true",
          })
        }
      >
        <option value="">すべて</option>
        <option value="false">未完了</option>
        <option value="true">完了</option>
      </select>
      <select
        aria-label="優先度フィルタ"
        value={filters.priority ?? ""}
        onChange={(e) =>
          onChange({
            ...filters,
            priority: (e.target.value || null) as Priority | null,
          })
        }
      >
        <option value="">すべての優先度</option>
        <option value="high">高</option>
        <option value="medium">中</option>
        <option value="low">低</option>
      </select>
      <label>
        <input
          type="checkbox"
          checked={filters.sort === "priority"}
          onChange={(e) => onChange({ ...filters, sort: e.target.checked ? "priority" : null })}
        />
        優先度順にソート
      </label>
    </div>
  );
}
