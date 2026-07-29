import { useCallback, useEffect, useState } from "react";
import ProgressDisplay from "../components/ProgressDisplay";
import TaskCompletionCheckbox from "../components/TaskCompletionCheckbox";
import TaskFilterBar, { type TaskFilters } from "../components/TaskFilterBar";
import TaskForm from "../components/TaskForm";
import { apiClient } from "../services/apiClient";
import type { Task, TaskInput } from "../services/types";

const INITIAL_FILTERS: TaskFilters = { q: "", completed: null, priority: null, sort: null };

export default function TaskListPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filters, setFilters] = useState<TaskFilters>(INITIAL_FILTERS);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadTasks = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.completed !== null) params.set("completed", String(filters.completed));
    if (filters.priority) params.set("priority", filters.priority);
    if (filters.sort) params.set("sort", filters.sort);
    const query = params.toString();
    const result = await apiClient.get<Task[]>(`/api/tasks${query ? `?${query}` : ""}`);
    setTasks(result);
  }, [filters]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function handleCreateOrUpdate(data: TaskInput) {
    if (editingTask) {
      await apiClient.put(`/api/tasks/${editingTask.id}`, data);
    } else {
      await apiClient.post("/api/tasks", data);
    }
    setShowForm(false);
    setEditingTask(null);
    await loadTasks();
  }

  async function handleDelete(taskId: string) {
    await apiClient.delete(`/api/tasks/${taskId}`);
    await loadTasks();
  }

  async function handleToggleCompletion(taskId: string, completed: boolean) {
    await apiClient.patch(`/api/tasks/${taskId}/completion`, { completed });
    await loadTasks();
  }

  async function handleActualDateChange(
    task: Task,
    field: "start_date_actual" | "end_date_actual",
    value: string
  ) {
    const payload: TaskInput = {
      title: task.title,
      description: task.description,
      priority: task.priority,
      start_date_planned: task.start_date_planned,
      end_date_planned: task.end_date_planned,
      start_date_actual: task.start_date_actual,
      end_date_actual: task.end_date_actual,
      parent_id: task.parent_id,
      [field]: value || null,
    };
    await apiClient.put(`/api/tasks/${task.id}`, payload);
    await loadTasks();
  }

  return (
    <div className="page">
      <h1>タスク一覧</h1>
      <TaskFilterBar filters={filters} onChange={setFilters} />
      <button
        className="btn-primary"
        onClick={() => {
          setEditingTask(null);
          setShowForm(true);
        }}
      >
        新規タスク作成
      </button>

      {showForm && (
        <TaskForm
          initial={editingTask}
          tasks={tasks}
          onSubmit={handleCreateOrUpdate}
          onCancel={() => setShowForm(false)}
        />
      )}

      <table className="task-table">
        <thead>
          <tr>
            <th>タスクID</th>
            <th>優先度</th>
            <th>タスク名</th>
            <th>開始予定日</th>
            <th>完了予定日</th>
            <th>開始日(実績)</th>
            <th>完了日(実績)</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.id}>
              <td>{task.id}</td>
              <td>{task.priority}</td>
              <td>
                <TaskCompletionCheckbox task={task} onToggle={handleToggleCompletion} />
                {task.title}
                <ProgressDisplay progress={task.progress_display} />
              </td>
              <td>{task.start_date_planned ?? "-"}</td>
              <td>{task.end_date_planned ?? "-"}</td>
              <td>
                <input
                  type="date"
                  aria-label={`${task.title} 開始日(実績)`}
                  value={task.start_date_actual ?? ""}
                  onChange={(e) =>
                    handleActualDateChange(task, "start_date_actual", e.target.value)
                  }
                />
              </td>
              <td>
                <input
                  type="date"
                  aria-label={`${task.title} 完了日(実績)`}
                  value={task.end_date_actual ?? ""}
                  onChange={(e) =>
                    handleActualDateChange(task, "end_date_actual", e.target.value)
                  }
                />
              </td>
              <td>
                <button
                  onClick={() => {
                    setEditingTask(task);
                    setShowForm(true);
                  }}
                >
                  編集
                </button>
                <button className="btn-danger" onClick={() => handleDelete(task.id)}>
                  削除
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
