import React, { createContext, useCallback, useContext, useState } from "react";
import type { UserPublic } from "./types";

interface AuthContextValue {
  user: UserPublic | null;
  setUser: (user: UserPublic | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<UserPublic | null>(null);
  const setUser = useCallback((u: UserPublic | null) => setUserState(u), []);

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth は AuthProvider 内で使用してください");
  }
  return context;
}
