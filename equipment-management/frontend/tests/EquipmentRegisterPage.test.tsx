import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

function renderApp() {
  return render(<App />);
}

async function fillValidForm() {
  await userEvent.type(screen.getByLabelText("管理番号"), "PC-0001");
  await userEvent.type(screen.getByLabelText("備品名"), "ノートPC");
  await userEvent.type(screen.getByLabelText("購入日"), "2026-08-01");
  await userEvent.type(screen.getByLabelText("金額"), "120000");
  await userEvent.selectOptions(screen.getByLabelText("カテゴリ"), "cat-pc");
}

describe("EquipmentRegisterPage", () => {
  beforeEach(() => {
    // 前のテストの遷移先が残らないように、毎回デフォルトルート(備品一覧)に戻す
    window.history.pushState({}, "", "/");
    vi.stubGlobal("fetch", vi.fn());
  });

  it("正常に登録すると完了メッセージと備品IDが表示される", async () => {
    // 初期表示される備品一覧("/")のマウント時fetchの分
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 }),
    });
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        id: "eq-abc12345",
        management_number: "PC-0001",
        name: "ノートPC",
        purchase_date: "2026-08-01",
        price: 120000,
        category_id: "cat-pc",
        status: "available",
      }),
    });

    renderApp();
    await userEvent.click(screen.getByRole("link", { name: "備品登録" }));
    await fillValidForm();
    await userEvent.click(screen.getByRole("button", { name: "登録" }));

    expect(await screen.findByText(/登録が完了しました/)).toHaveTextContent("eq-abc12345");
  });

  it("入力チェックエラー時にエラー一覧が表示される", async () => {
    // 初期表示される備品一覧("/")のマウント時fetchの分
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 }),
    });
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        errors: [
          { field: "management_number", message: "管理番号を入力してください" },
          { field: "name", message: "備品名を入力してください" },
        ],
      }),
    });

    renderApp();
    await userEvent.click(screen.getByRole("link", { name: "備品登録" }));
    await userEvent.selectOptions(screen.getByLabelText("カテゴリ"), "cat-pc");
    await userEvent.click(screen.getByRole("button", { name: "登録" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert")).toHaveTextContent("管理番号を入力してください");
    expect(screen.getByRole("alert")).toHaveTextContent("備品名を入力してください");
  });
});
