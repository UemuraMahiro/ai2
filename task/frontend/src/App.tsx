import { Link, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import CalendarSettingsPage from "./pages/CalendarSettingsPage";
import LoginPage from "./pages/LoginPage";
import PasswordUpdatePage from "./pages/PasswordUpdatePage";
import SignupPage from "./pages/SignupPage";
import TaskListPage from "./pages/TaskListPage";
import WbsPage from "./pages/WbsPage";
import { apiClient } from "./services/apiClient";
import { AuthProvider, useAuth } from "./services/authContext";

function NavBar() {
  const { user, setUser } = useAuth();
  if (!user) return null;

  async function handleLogout() {
    await apiClient.post("/api/auth/logout");
    setUser(null);
  }

  return (
    <nav className="navbar">
      <Link to="/tasks">タスク一覧</Link>
      <Link to="/wbs">WBS</Link>
      <Link to="/password">パスワード更新</Link>
      <Link to="/calendar-settings">稼働日設定</Link>
      <button onClick={handleLogout}>ログアウト</button>
    </nav>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavBar />
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/tasks"
          element={
            <ProtectedRoute>
              <TaskListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/wbs"
          element={
            <ProtectedRoute>
              <WbsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/password"
          element={
            <ProtectedRoute>
              <PasswordUpdatePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/calendar-settings"
          element={
            <ProtectedRoute>
              <CalendarSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/tasks" replace />} />
      </Routes>
    </AuthProvider>
  );
}
