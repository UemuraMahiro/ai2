import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, ApiError } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import type { UserPublic } from "../services/types";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const user = await apiClient.post<UserPublic>("/api/auth/login", {
        username,
        password,
      });
      setUser(user);
      navigate("/tasks");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("ユーザー名またはパスワードが正しくありません");
      } else {
        setError("ログインに失敗しました");
      }
    }
  }

  return (
    <div className="page">
      <h1>ログイン</h1>
      <form onSubmit={handleSubmit}>
        <label htmlFor="username">ユーザー名</label>
        <input
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label htmlFor="password">パスワード</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p role="alert">{error}</p>}
        <button type="submit">ログイン</button>
      </form>
      <p>
        アカウントをお持ちでないですか？ <Link to="/signup">アカウント作成</Link>
      </p>
    </div>
  );
}
