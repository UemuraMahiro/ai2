import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient, ApiError } from "../services/apiClient";
import { useAuth } from "../services/authContext";

export default function PasswordUpdatePage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.put("/api/auth/password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      // パスワード更新時は全セッションが無効化されるため、再ログインが必要 (FR-019)
      setUser(null);
      navigate("/login");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("現在のパスワードが正しくありません");
      } else {
        setError("パスワード更新に失敗しました");
      }
    }
  }

  return (
    <div className="page">
      <h1>パスワード更新</h1>
      <form onSubmit={handleSubmit}>
        <label htmlFor="current_password">現在のパスワード</label>
        <input
          id="current_password"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
        />
        <label htmlFor="new_password">新しいパスワード</label>
        <input
          id="new_password"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
          minLength={8}
        />
        {error && <p role="alert">{error}</p>}
        <button type="submit">更新</button>
      </form>
    </div>
  );
}
