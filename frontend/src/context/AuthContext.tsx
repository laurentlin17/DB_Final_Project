import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api/client";
import type { AppUser } from "../types";

interface AuthContextValue {
  user: AppUser | null;
  token: string | null;
  demoUsers: AppUser[];
  loading: boolean;
  login: (userId: string, password: string) => Promise<AppUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("nycu_token"));
  const [demoUsers, setDemoUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    api
      .get<AppUser[]>("/auth/demo-users/")
      .then((res) => setDemoUsers(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    api
      .get<AppUser>("/auth/me/")
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem("nycu_token");
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = async (userId: string, password: string): Promise<AppUser> => {
    const res = await api.post<{ token: string; user: AppUser }>("/auth/login/", {
      user_id: userId,
      password,
    });
    localStorage.setItem("nycu_token", res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem("nycu_token");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, demoUsers, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
