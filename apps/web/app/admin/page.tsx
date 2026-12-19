'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { API_BASE, useSession } from '../../components/auth/session-provider';

export default function AdminPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!loading && user?.role !== 'admin') router.replace('/');
  }, [loading, user, router]);
  const query = useQuery({
    queryKey: ['admin-overview', accessToken],
    enabled: Boolean(accessToken && user?.role === 'admin'),
    queryFn: async () => {
      const headers = { authorization: `Bearer ${accessToken}` };
      const [users, problems, contests, system] = await Promise.all([
        fetch(`${API_BASE}/admin/users`, { headers, cache: 'no-store' }),
        fetch(`${API_BASE}/admin/problems`, { headers, cache: 'no-store' }),
        fetch(`${API_BASE}/admin/contests`, { headers, cache: 'no-store' }),
        fetch(`${API_BASE}/admin/system/overview`, {
          headers,
          cache: 'no-store',
        }),
      ]);
      if (![users, problems, contests, system].every((response) => response.ok))
        throw new Error('無法載入後台資料。');
      const systemData = (await system.json()) as {
        mongo: string;
        pendingSubmissions: number;
        judgingSubmissions: number;
        queue: {
          available: boolean;
          waiting: number | null;
          failed: number | null;
        };
        workerOnline: boolean | null;
      };
      return {
        users: ((await users.json()) as { total: number }).total,
        problems: ((await problems.json()) as unknown[]).length,
        contests: ((await contests.json()) as { total: number }).total,
        system: systemData,
      };
    },
  });
  if (loading || user?.role !== 'admin')
    return <main className="mx-auto max-w-6xl px-4 py-6">正在載入後台…</main>;
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <h1 className="mb-5">管理後台</h1>
      {query.isPending && <p>正在載入後台資料…</p>}
      {query.isError && <p role="alert">無法載入後台資料。</p>}
      {query.data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['帳號', query.data.users, '/admin'],
            ['題目', query.data.problems, '/admin/problems'],
            ['競賽', query.data.contests, '/admin'],
            [
              '等待評測',
              query.data.system.pendingSubmissions,
              '/admin/submissions',
            ],
            [
              '評測中',
              query.data.system.judgingSubmissions,
              '/admin/submissions',
            ],
            [
              '佇列等待',
              query.data.system.queue.waiting ?? '無法連線',
              '/admin/submissions',
            ],
            [
              'MongoDB',
              query.data.system.mongo === 'connected' ? '已連線' : '中斷',
              '/admin',
            ],
            [
              'Redis 佇列',
              query.data.system.queue.available ? '已連線' : '中斷',
              '/admin',
            ],
            [
              'Judge Worker',
              query.data.system.workerOnline === null
                ? '無法確認'
                : query.data.system.workerOnline
                  ? '運行中'
                  : '未連線',
              '/admin',
            ],
          ].map(([label, value, href]) => (
            <Link
              key={label}
              href={String(href)}
              className="rounded-lg border border-[var(--mars-border)] bg-white p-4"
            >
              <span className="block text-sm text-[var(--mars-text-secondary)]">
                {label}
              </span>
              <strong className="mt-2 block text-2xl">{value}</strong>
            </Link>
          ))}
        </div>
      )}
      <nav className="mt-6 flex flex-wrap gap-2 text-sm">
        <Link
          href="/admin/problems"
          className="rounded-md border border-[var(--mars-border)] px-3 py-2"
        >
          管理題目
        </Link>
        <Link
          href="/admin/languages"
          className="rounded-md border border-[var(--mars-border)] px-3 py-2"
        >
          管理語言
        </Link>
        <Link
          href="/admin/users"
          className="rounded-md border border-[var(--mars-border)] px-3 py-2"
        >
          管理帳號
        </Link>
        <Link
          href="/admin/audit-logs"
          className="rounded-md border border-[var(--mars-border)] px-3 py-2"
        >
          稽核紀錄
        </Link>
        <Link
          href="/admin/submissions"
          className="rounded-md border border-[var(--mars-border)] px-3 py-2"
        >
          評測管理
        </Link>
      </nav>
    </main>
  );
}
