import { createContext, useContext, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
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
        <nav>
          <Link to="/">備品一覧</Link>
          <Link to="/equipment/register">備品登録</Link>
          <Link to="/equipment/lending">貸出</Link>
          <Link to="/equipment/return">返却</Link>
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
