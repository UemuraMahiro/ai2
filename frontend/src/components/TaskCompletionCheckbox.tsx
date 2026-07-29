import type { Task } from "../services/types";

interface TaskCompletionCheckboxProps {
  task: Task;
  onToggle: (taskId: string, completed: boolean) => void;
}

export default function TaskCompletionCheckbox({
  task,
  onToggle,
}: TaskCompletionCheckboxProps) {
  return (
    <label className="completion-checkbox">
      <input
        type="checkbox"
        checked={task.completed}
        onChange={(e) => onToggle(task.id, e.target.checked)}
        aria-label={`${task.title} の完了状態`}
      />
      {task.completed ? "完了" : "未完了"}
    </label>
  );
}
