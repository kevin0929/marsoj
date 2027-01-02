'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useSession } from './session-provider';

/** Shown in place of any page until the visitor signs in. */
export function LoginForm() {
  const router = useRouter();
  const pathname = usePathname();
  const { login } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const user = await login(username, password);
      // Elsewhere, the requested page appears by itself.
      if (pathname === '/login')
        router.replace(user.role === 'admin' ? '/admin/problems' : '/problems');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '登入失敗，請稍後再試。',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-64px)] max-w-[72rem] place-items-center px-4 py-6 md:px-8">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-lg border border-[var(--mars-border)] bg-white p-5 shadow-[0_12px_40px_rgba(25,42,61,0.06)] md:p-6"
      >
        <h1>登入</h1>
        <div className="mt-5 space-y-4">
          <label className="block text-sm font-medium" htmlFor="username">
            帳號
            <input
              id="username"
              autoComplete="username"
              required
              maxLength={128}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="mt-2 h-9 w-full rounded-md border border-[var(--mars-border)] bg-white px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-[var(--mars-primary)] focus:ring-2 focus:ring-[var(--mars-primary)]/15"
            />
          </label>
          <label className="block text-sm font-medium" htmlFor="password">
            密碼
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={1024}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 h-9 w-full rounded-md border border-[var(--mars-border)] bg-white px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-[var(--mars-primary)] focus:ring-2 focus:ring-[var(--mars-primary)]/15"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-[var(--mars-danger)]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {submitting ? '登入中…' : '登入'}
          </button>
        </div>
      </form>
    </main>
  );
}
