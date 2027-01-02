'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  API_BASE,
  API_ORIGIN,
  authFetch,
  getAccessToken,
  onSessionChange,
  refreshSession,
  setSession,
  type AuthSession,
  type AuthUser,
} from '../../lib/session-client';

interface AuthContextValue {
  /** Identifies the sign-in. Send requests with authFetch, not this token. */
  accessToken: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [session, setVisibleSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    // Renewing the token of the same user must not re-render the pages: they
    // would reload their data and drop unsaved edits.
    const unsubscribe = onSessionChange((next) =>
      setVisibleSession((previous) =>
        previous && next && previous.user.id === next.user.id ? previous : next,
      ),
    );
    void refreshSession()
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (response.status === 401)
      throw new Error('帳號或密碼錯誤，請重新輸入。');
    if (response.status === 429)
      throw new Error('登入次數過多，請一分鐘後再試。');
    if (!response.ok) throw new Error('目前無法登入，請稍後再試。');
    const next = (await response.json()) as AuthSession;
    setSession(next);
    return next.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setSession(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      accessToken: session?.accessToken ?? null,
      user: session?.user ?? null,
      loading,
      login,
      logout,
    }),
    [session, loading, login, logout],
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

export { API_BASE, API_ORIGIN, authFetch, getAccessToken };
