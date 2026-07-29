import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TaskFilterBar, { type TaskFilters } from "../src/components/TaskFilterBar";

const INITIAL: TaskFilters = { q: "", completed: null, priority: null, sort: null };

describe("TaskFilterBar", () => {
  it("キーワード入力で onChange が呼ばれる", async () => {
    const onChange = vi.fn();
    render(<TaskFilterBar filters={INITIAL} onChange={onChange} />);
    await userEvent.type(screen.getByLabelText("キーワード検索"), "資料");
    expect(onChange).toHaveBeenCalled();
  });

  it("優先度フィルタ選択で onChange が呼ばれる", async () => {
    const onChange = vi.fn();
    render(<TaskFilterBar filters={INITIAL} onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText("優先度フィルタ"), "high");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ priority: "high" }));
  });

  it("優先度順ソートのチェックで onChange が呼ばれる", async () => {
    const onChange = vi.fn();
    render(<TaskFilterBar filters={INITIAL} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText("優先度順にソート"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ sort: "priority" }));
  });
});
