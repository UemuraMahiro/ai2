import { createContext, useContext, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { EquipmentListPage } from "./pages/EquipmentListPage";
import { EquipmentRegisterPage } from "./pages/EquipmentRegisterPage";
import { LendingPage } from "./pages/LendingPage";
import { ReturnPage } from "./pages/ReturnPage";
import type { UserRole } from "./services/apiClient";

export const RoleContext = createContext<UserRole>("admin");

export function useRole(): UserRole {
  return useContext(RoleContext);
}

function RoleSwitcher({ role, onChange }: { role: UserRole; onChange: (role: UserRole) => void }) {
  return (
    <div className="role-switcher">
      <label>
        ロール(開発用・暫定ログイン代替):
        <select value={role} onChange={(e) => onChange(e.target.value as UserRole)}>
          <option value="admin">admin</option>
          <option value="dept_manager">dept_manager</option>
        </select>
      </label>
    </div>
  );
}

export function App() {
  const [role, setRole] = useState<UserRole>("admin");

  return (
    <RoleContext.Provider value={role}>
      <BrowserRouter>
        <RoleSwitcher role={role} onChange={setRole} />
        <nav className="main-nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : undefined)}>
            備品一覧
          </NavLink>
          <NavLink
            to="/equipment/register"
            className={({ isActive }) => (isActive ? "active" : undefined)}
          >
            備品登録
          </NavLink>
          <NavLink
            to="/equipment/lending"
            className={({ isActive }) => (isActive ? "active" : undefined)}
          >
            貸出
          </NavLink>
          <NavLink
            to="/equipment/return"
            className={({ isActive }) => (isActive ? "active" : undefined)}
          >
            返却
          </NavLink>
        </nav>
        <Routes>
          <Route path="/" element={<EquipmentListPage />} />
          <Route path="/equipment/register" element={<EquipmentRegisterPage />} />
          <Route path="/equipment/lending" element={<LendingPage />} />
          <Route path="/equipment/return" element={<ReturnPage />} />
        </Routes>
      </BrowserRouter>
    </RoleContext.Provider>
  );
}
