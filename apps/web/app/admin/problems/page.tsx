'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  API_BASE,
  useSession,
} from '../../../components/auth/session-provider';

interface ProblemRow {
  _id: string;
  problemCode: string;
  title: string;
  status: string;
  difficulty: string;
  updatedAt?: string;
}

const statusName: Record<string, string> = {
  draft: '草稿',
  published: '已發布',
  hidden: '已隱藏',
  archived: '已封存',
};

export default function AdminProblemsPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [items, setItems] = useState<ProblemRow[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!accessToken || !user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'admin') {
      router.replace('/problems');
      return;
    }
    let active = true;
    fetch(`${API_BASE}/admin/problems`, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('無法載入題目。');
        return response.json() as Promise<ProblemRow[]>;
      })
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : '無法載入題目。');
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, user, loading, router]);

  const filtered = items.filter((item) =>
    `${item.problemCode} ${item.title}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  if (loading || !user || user.role !== 'admin')
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">正在確認管理員身分…</main>
    );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>題目管理</h1>
        <Link
          href="/admin/problems/new"
          className="inline-flex h-9 items-center rounded-md bg-[var(--mars-action)] px-4 text-sm font-semibold text-[var(--mars-text-primary)]"
        >
          新增題目
        </Link>
      </header>
      <div className="mb-4 max-w-sm">
        <label htmlFor="admin-problem-search" className="sr-only">
          搜尋題號或名稱
        </label>
        <input
          id="admin-problem-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜尋題號或名稱"
          className="h-9 w-full rounded-md border border-[var(--mars-border)] px-3 text-sm"
        />
      </div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-[var(--mars-danger)]">
          {error}
        </p>
      )}
      {fetching ? (
        <p>正在載入題目…</p>
      ) : filtered.length ? (
        <div className="overflow-hidden rounded-lg border border-[var(--mars-border)] bg-white">
          <div className="hidden grid-cols-[8rem_minmax(0,1fr)_6rem_6rem] gap-4 bg-[var(--mars-surface)] px-4 py-2 text-xs font-semibold md:grid">
            <span>題號</span>
            <span>標題</span>
            <span>難度</span>
            <span>狀態</span>
          </div>
          <ul>
            {filtered.map((item) => (
              <li key={item._id}>
                <Link
                  href={`/admin/problems/${encodeURIComponent(item._id)}`}
                  className="grid gap-1 border-t border-[var(--mars-border)] px-4 py-3 text-sm hover:bg-[var(--mars-surface)] md:grid-cols-[8rem_minmax(0,1fr)_6rem_6rem] md:items-center md:gap-4"
                >
                  <span className="font-mono text-[var(--mars-text-secondary)]">
                    {item.problemCode}
                  </span>
                  <span className="font-medium">{item.title}</span>
                  <span className="capitalize text-[var(--mars-text-secondary)]">
                    {item.difficulty}
                  </span>
                  <span>{statusName[item.status] ?? item.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--mars-border)] bg-white px-4 py-8 text-center text-sm">
          <p>目前沒有符合條件的題目。</p>
          <Link
            href="/admin/problems/new"
            className="mt-3 inline-flex h-9 items-center rounded-md bg-[var(--mars-action)] px-4 font-semibold"
          >
            新增題目
          </Link>
        </div>
      )}
    </main>
  );
}
