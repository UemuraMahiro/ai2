import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ProtectedRoute from "../src/components/ProtectedRoute";
import { AuthProvider } from "../src/services/authContext";

function Dashboard() {
  return <div>ダッシュボード</div>;
}

function LoginStub() {
  return <div>ログインページ</div>;
}

describe("ProtectedRoute", () => {
  it("未認証状態ではログインページにリダイレクトされる", () => {
    render(
      <MemoryRouter initialEntries={["/tasks"]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginStub />} />
            <Route
              path="/tasks"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("ログインページ")).toBeInTheDocument();
    expect(screen.queryByText("ダッシュボード")).not.toBeInTheDocument();
  });
});
