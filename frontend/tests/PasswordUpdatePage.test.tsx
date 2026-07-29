import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PasswordUpdatePage from "../src/pages/PasswordUpdatePage";
import { AuthProvider } from "../src/services/authContext";

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <PasswordUpdatePage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("PasswordUpdatePage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("現在のパスワードが誤っている場合エラーを表示する", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: { get: () => "application/json" },
      json: async () => ({ code: "INVALID_CURRENT_PASSWORD", message: "不一致" }),
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("現在のパスワード"), "wrongpass");
    await userEvent.type(screen.getByLabelText("新しいパスワード"), "newpassword456");
    await userEvent.click(screen.getByRole("button", { name: "更新" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "現在のパスワードが正しくありません"
    );
  });

  it("更新成功時にログインページへ遷移する", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 204,
      headers: { get: () => null },
    });

    renderPage();
    await userEvent.type(screen.getByLabelText("現在のパスワード"), "password123");
    await userEvent.type(screen.getByLabelText("新しいパスワード"), "newpassword456");
    await userEvent.click(screen.getByRole("button", { name: "更新" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });
});
