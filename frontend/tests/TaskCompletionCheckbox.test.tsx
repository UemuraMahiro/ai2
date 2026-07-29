import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TaskCompletionCheckbox from "../src/components/TaskCompletionCheckbox";
import type { Task } from "../src/services/types";

const baseTask: Task = {
  id: "1",
  owner_id: "u1",
  title: "タスクA",
  description: null,
  priority: "medium",
  start_date_planned: null,
  end_date_planned: null,
  start_date_actual: null,
  end_date_actual: null,
  completed: false,
  parent_id: null,
  man_days: null,
  deadline_color: "normal",
  progress_display: null,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

describe("TaskCompletionCheckbox", () => {
  it("チェックすると完了表示に変化し onToggle が呼ばれる", async () => {
    const onToggle = vi.fn();
    render(<TaskCompletionCheckbox task={baseTask} onToggle={onToggle} />);

    expect(screen.getByText("未完了")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("1", true);
  });

  it("完了済みタスクは完了表示になる", () => {
    render(
      <TaskCompletionCheckbox task={{ ...baseTask, completed: true }} onToggle={vi.fn()} />
    );
    expect(screen.getByText("完了")).toBeInTheDocument();
  });
});
