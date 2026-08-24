import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

function renderApp() {
  return render(<App />);
}

describe("EquipmentListPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("備品一覧が取得され管理番号・備品名・状態・カテゴリ・貸与先が表示される", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        items: [
          {
            id: "eq-abc12345",
            management_number: "PC-001",
            name: "ノートPC",
            status: "lent",
            category_id: "cat-pc",
            category_name: "PC",
            lending: { employee_number: "E0001", employee_name: "山田太郎" },
          },
        ],
        total: 1,
      }),
    });

    renderApp();

    expect(await screen.findByText("PC-001")).toBeInTheDocument();
    expect(screen.getByText("ノートPC")).toBeInTheDocument();
    expect(screen.getByText("貸与中")).toBeInTheDocument();
    expect(screen.getByText("PC")).toBeInTheDocument();
    expect(screen.getByText(/山田太郎/)).toHaveTextContent("E0001");
  });

  it("ロールヘッダが不正な場合は401エラーメッセージが表示される", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({
        errors: [{ field: null, message: "認証情報が無効です" }],
      }),
    });

    renderApp();

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("alert")).toHaveTextContent("認証情報が無効です");
  });
});
