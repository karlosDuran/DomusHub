import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError, UserMe } from '../api/client';

interface AuthContextValue {
  user: UserMe | null;
  loading: boolean;
  login: (userId: number, pin: string) => Promise<UserMe>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setUser: (user: UserMe | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (userId: number, pin: string) => {
    const me = await api.login(userId, pin);
    setUser(me);
    return me;
  };

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshMe, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
