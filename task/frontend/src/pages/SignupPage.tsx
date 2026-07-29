import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, ApiError } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import type { UserPublic } from "../services/types";

export default function SignupPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const user = await apiClient.post<UserPublic>("/api/auth/signup", {
        username,
        password,
      });
      setUser(user);
      navigate("/tasks");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError("そのユーザー名は既に使用されています");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("アカウント作成に失敗しました");
      }
    }
  }

  return (
    <div className="page">
      <h1>アカウント作成</h1>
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
          minLength={8}
        />
        {error && <p role="alert">{error}</p>}
        <button type="submit">作成</button>
      </form>
      <p>
        既にアカウントをお持ちですか？ <Link to="/login">ログイン</Link>
      </p>
    </div>
  );
}
