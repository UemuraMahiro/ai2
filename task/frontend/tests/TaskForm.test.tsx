import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TaskForm from "../src/components/TaskForm";

describe("TaskForm", () => {
  it("空文字タスク名を拒否する", async () => {
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} />);
    await userEvent.clear(screen.getByLabelText("タスク名"));
    await userEvent.click(screen.getByRole("button", { name: "登録" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("タスク名は必須です");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("開始予定日が完了予定日より後の場合エラーを表示する", async () => {
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText("タスク名"), "タスク");
    await userEvent.type(screen.getByLabelText("開始予定日"), "2026-08-01");
    await userEvent.type(screen.getByLabelText("完了予定日"), "2026-07-01");
    await userEvent.click(screen.getByRole("button", { name: "登録" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "開始予定日は完了予定日より前である必要があります"
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("メモの入力欄には1000文字の上限が設定されている", async () => {
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} />);
    const textarea = screen.getByLabelText("メモ") as HTMLTextAreaElement;

    expect(textarea.maxLength).toBe(1000);
  });

  it("有効な入力で onSubmit が呼ばれる", async () => {
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText("タスク名"), "タスクA");
    await userEvent.click(screen.getByRole("button", { name: "登録" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: "タスクA", priority: "medium" })
    );
  });
});
