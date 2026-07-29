import { useEffect, useState } from "react";
import type { Priority, Task, TaskInput } from "../services/types";

interface TaskFormProps {
  initial?: Task | null;
  tasks?: Task[];
  onSubmit: (data: TaskInput) => Promise<void> | void;
  onCancel?: () => void;
}

export default function TaskForm({ initial, tasks = [], onSubmit, onCancel }: TaskFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? "medium");
  const [startDatePlanned, setStartDatePlanned] = useState(initial?.start_date_planned ?? "");
  const [endDatePlanned, setEndDatePlanned] = useState(initial?.end_date_planned ?? "");
  const [startDateActual, setStartDateActual] = useState(initial?.start_date_actual ?? "");
  const [endDateActual, setEndDateActual] = useState(initial?.end_date_actual ?? "");
  const [parentId, setParentId] = useState<string>(initial?.parent_id ?? "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(initial?.title ?? "");
    setDescription(initial?.description ?? "");
    setPriority(initial?.priority ?? "medium");
    setStartDatePlanned(initial?.start_date_planned ?? "");
    setEndDatePlanned(initial?.end_date_planned ?? "");
    setStartDateActual(initial?.start_date_actual ?? "");
    setEndDateActual(initial?.end_date_actual ?? "");
    setParentId(initial?.parent_id ?? "");
  }, [initial]);

  function validate(): string | null {
    if (!title.trim()) {
      return "タスク名は必須です";
    }
    if (description.length > 1000) {
      return "説明は1000文字以内で入力してください";
    }
    if (startDatePlanned && endDatePlanned && startDatePlanned > endDatePlanned) {
      return "開始予定日は完了予定日より前である必要があります";
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    await onSubmit({
      title,
      description: description || null,
      priority,
      start_date_planned: startDatePlanned || null,
      end_date_planned: endDatePlanned || null,
      start_date_actual: startDateActual || null,
      end_date_actual: endDateActual || null,
      parent_id: parentId || null,
    });
  }

  const parentCandidates = tasks.filter((t) => t.id !== initial?.id);

  return (
    <form onSubmit={handleSubmit} className="task-form" noValidate>
      <label htmlFor="title">タスク名</label>
      <textarea id="title" value={title} onChange={(e) => setTitle(e.target.value)} required />

      <div className="task-form-row">
        <div>
          <label htmlFor="priority">優先度</label>
          <select
            id="priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
          >
            <option value="high">高</option>
            <option value="medium">中</option>
            <option value="low">低</option>
          </select>
        </div>

        <div>
          <label htmlFor="start_date_planned">開始予定日</label>
          <input
            id="start_date_planned"
            type="date"
            value={startDatePlanned ?? ""}
            onChange={(e) => setStartDatePlanned(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="end_date_planned">完了予定日</label>
          <input
            id="end_date_planned"
            type="date"
            value={endDatePlanned ?? ""}
            onChange={(e) => setEndDatePlanned(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="start_date_actual">開始日（実績）</label>
          <input
            id="start_date_actual"
            type="date"
            value={startDateActual ?? ""}
            onChange={(e) => setStartDateActual(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="end_date_actual">完了日（実績）</label>
          <input
            id="end_date_actual"
            type="date"
            value={endDateActual ?? ""}
            onChange={(e) => setEndDateActual(e.target.value)}
          />
        </div>
      </div>

      <label htmlFor="parent_id">親タスク（WBS階層）</label>
      <select id="parent_id" value={parentId} onChange={(e) => setParentId(e.target.value)}>
        <option value="">（ルート）</option>
        {parentCandidates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </select>

      <label htmlFor="description">メモ</label>
      <textarea
        id="description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={1000}
      />

      {error && <p role="alert">{error}</p>}

      <button type="submit">登録</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          キャンセル
        </button>
      )}
    </form>
  );
}

