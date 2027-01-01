export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:3001/api/v1';

/** Empty when the API shares the address of the site. */
export const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '');

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'user' | 'admin';
}

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
}

let current: AuthSession | null = null;
let pendingRefresh: Promise<AuthSession | null> | null = null;
const listeners = new Set<(session: AuthSession | null) => void>();

export function getAccessToken(): string | null {
  return current?.accessToken ?? null;
}

export function setSession(session: AuthSession | null) {
  current = session;
  for (const listener of listeners) listener(session);
}

export function onSessionChange(
  listener: (session: AuthSession | null) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function requestRefresh(): Promise<AuthSession | null> {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('無法更新登入狀態。');
  return (await response.json()) as AuthSession;
}

/**
 * Resolves to null only when the server says the session has ended. Network and
 * server errors reject, so a short outage does not sign the user out.
 */
export function refreshSession(): Promise<AuthSession | null> {
  if (pendingRefresh) return pendingRefresh;
  // Refresh tokens are single use and shared by all tabs, so tabs take turns.
  const renew = async () => {
    const session = await requestRefresh();
    setSession(session);
    return session;
  };
  pendingRefresh = (async () => {
    try {
      return 'locks' in navigator
        ? await navigator.locks.request('mars-session-refresh', renew)
        : await renew();
    } finally {
      pendingRefresh = null;
    }
  })();
  return pendingRefresh;
}

/** Sends a request as the signed-in user and renews an expired access token. */
export async function authFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const send = (session: AuthSession | null) => {
    const headers = new Headers(init.headers);
    if (session) headers.set('authorization', `Bearer ${session.accessToken}`);
    return fetch(url, { ...init, headers });
  };
  const used = current;
  const response = await send(used);
  if (response.status !== 401 || !used) return response;

  const renewed =
    current && current.accessToken !== used.accessToken
      ? current
      : await refreshSession().catch(() => null);
  // Another tab may have signed in as someone else; never resend as them.
  if (!renewed || renewed.user.id !== used.user.id) return response;
  return send(renewed);
}
