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

const CACHED_USER_KEY = 'casahub_last_user_v1';

function readCachedUser(): UserMe | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? (JSON.parse(raw) as UserMe) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(u: UserMe | null) {
  try {
    if (u) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(u));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);

  const setUser = useCallback((next: UserMe | null) => {
    setUserState(next);
    writeCachedUser(next);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      } else if (err instanceof ApiError && err.isServerUnavailable) {
        const cached = readCachedUser();
        if (cached) {
          setUserState(cached);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [setUser]);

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
