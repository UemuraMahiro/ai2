import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SignupPage from "../src/pages/SignupPage";
import { AuthProvider } from "../src/services/authContext";

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <SignupPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("SignupPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("空のユーザー名では送信できない（HTML5 required 検証）", async () => {
    renderPage();
    const usernameInput = screen.getByLabelText("ユーザー名") as HTMLInputElement;
    expect(usernameInput.required).toBe(true);
  });

  it("正常に送信するとサインアップ API が呼ばれる", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 201,
      headers: { get: () => "application/json" },
      json: async () => ({ id: "1", username: "alice123", created_at: "2026-01-01" }),
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("ユーザー名"), "alice123");
    await userEvent.type(screen.getByLabelText("パスワード"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "作成" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });

  it("ユーザー名重複時に 409 エラーメッセージを表示する", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: { get: () => "application/json" },
      json: async () => ({ code: "USERNAME_TAKEN", message: "重複" }),
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("ユーザー名"), "alice123");
    await userEvent.type(screen.getByLabelText("パスワード"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "作成" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "そのユーザー名は既に使用されています"
    );
  });
});
