'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:3001/api/v1';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'user' | 'admin';
}

interface AuthContextValue {
  accessToken: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

interface AuthSession {
  accessToken: string;
  user: AuthUser;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingRefresh = useRef<Promise<AuthSession | null> | null>(null);

  const requestRefresh = useCallback(() => {
    if (pendingRefresh.current) return pendingRefresh.current;

    const request = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (response) =>
        response.ok ? ((await response.json()) as AuthSession) : null,
      )
      .finally(() => {
        pendingRefresh.current = null;
      });
    pendingRefresh.current = request;
    return request;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const session = await requestRefresh();
      setAccessToken(session?.accessToken ?? null);
      setUser(session?.user ?? null);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [requestRefresh]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) throw new Error('帳號或密碼錯誤，請重新輸入。');
    const session = (await response.json()) as {
      accessToken: string;
      user: AuthUser;
    };
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void requestRefresh()
      .then((session) => {
        if (!active) return;
        setAccessToken(session?.accessToken ?? null);
        setUser(session?.user ?? null);
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestRefresh]);

  const value = useMemo(
    () => ({ accessToken, user, loading, login, logout, refresh }),
    [accessToken, user, loading, login, logout, refresh],
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useSession() {
  const context = useContext(AuthContext);
  if (!context)
    throw new Error('useSession must be used inside SessionProvider.');
  return context;
}

export { API_BASE };
