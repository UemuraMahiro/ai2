import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

function renderApp() {
  return render(<App />);
}

async function fillValidForm() {
  await userEvent.type(screen.getByLabelText("備品ID"), "eq-abc12345");
  await userEvent.type(screen.getByLabelText("貸与先(社員番号)"), "E0001");
  await userEvent.type(screen.getByLabelText("貸与日"), "2026-08-20");
  await userEvent.type(screen.getByLabelText("返却予定日"), "2026-08-27");
}

describe("LendingPage", () => {
  beforeEach(() => {
    // 前のテストの遷移先が残らないように、毎回デフォルトルート(備品一覧)に戻す
    window.history.pushState({}, "", "/");
    vi.stubGlobal("fetch", vi.fn());
  });

  it("正常に貸出登録すると完了メッセージが表示される", async () => {
    // 初期表示される備品一覧("/")のマウント時fetchの分
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 }),
    });
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: "lr-abc12345",
        equipment_id: "eq-abc12345",
        employee_number: "E0001",
        lending_date: "2026-08-20",
        return_due_date: "2026-08-27",
        return_date: null,
      }),
    });

    renderApp();
    await userEvent.click(screen.getByRole("link", { name: "貸出" }));
    await fillValidForm();
    await userEvent.click(screen.getByRole("button", { name: "貸出登録" }));

    expect(await screen.findByText(/貸出登録が完了しました/)).toHaveTextContent("eq-abc12345");
  });

  it("既に貸与中の場合は409エラーメッセージが表示される", async () => {
    // 初期表示される備品一覧("/")のマウント時fetchの分
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 }),
    });
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        errors: [{ field: null, message: "この備品は既に貸与中です" }],
      }),
    });

    renderApp();
    await userEvent.click(screen.getByRole("link", { name: "貸出" }));
    await fillValidForm();
    await userEvent.click(screen.getByRole("button", { name: "貸出登録" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert")).toHaveTextContent("この備品は既に貸与中です");
  });
});
