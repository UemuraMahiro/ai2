import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "../src/pages/LoginPage";
import { AuthProvider } from "../src/services/authContext";

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("ログイン成功でエラー表示がないこと", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({ id: "1", username: "alice123", created_at: "2026-01-01" }),
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("ユーザー名"), "alice123");
    await userEvent.type(screen.getByLabelText("パスワード"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("誤ったパスワードで 401 エラーメッセージを表示する", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: { get: () => "application/json" },
      json: async () => ({ code: "INVALID_CREDENTIALS", message: "認証失敗" }),
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("ユーザー名"), "alice123");
    await userEvent.type(screen.getByLabelText("パスワード"), "wrongpass");
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ユーザー名またはパスワードが正しくありません"
    );
  });
});
