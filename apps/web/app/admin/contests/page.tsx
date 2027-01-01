'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  API_BASE,
  authFetch,
  useSession,
} from '../../../components/auth/session-provider';
import { contestStatusLabels } from '../../../lib/contest-status';

interface ContestRow {
  contestCode: string;
  title: string;
  startAt: string;
  endAt: string;
  status: string;
  problemCount: number;
}

const PAGE_SIZE = 20;

export default function AdminContestsPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [page, setPage] = useState(1);
  const isAdmin = user?.role === 'admin';
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (!isAdmin) router.replace('/contests');
  }, [loading, user, isAdmin, router]);
  const query = useQuery({
    queryKey: ['admin-contests', accessToken, page],
    enabled: Boolean(accessToken && isAdmin),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}/admin/contests?page=${page}&pageSize=${PAGE_SIZE}`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('無法載入競賽。');
      return (await response.json()) as { items: ContestRow[]; total: number };
    },
  });
  if (loading || !isAdmin)
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">正在確認管理員身分…</main>
    );
  const pageCount = Math.ceil((query.data?.total ?? 0) / PAGE_SIZE);
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>競賽管理</h1>
        {Boolean(query.data?.items.length) && <NewContestLink />}
      </header>
      {query.isPending && <p>正在載入競賽…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-[var(--mars-danger)]">
          {query.error.message}
        </p>
      )}
      {query.data &&
        (query.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="bg-[var(--mars-surface)] text-xs font-semibold">
                <tr>
                  <th className="px-4 py-2.5">競賽編號</th>
                  <th className="px-4 py-2.5">名稱</th>
                  <th className="px-4 py-2.5">開始</th>
                  <th className="px-4 py-2.5">結束</th>
                  <th className="px-4 py-2.5">題數</th>
                  <th className="px-4 py-2.5">狀態</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((contest) => (
                  <tr
                    key={contest.contestCode}
                    className="border-t border-[var(--mars-border)]"
                  >
                    <td className="px-4 py-2.5 font-mono">
                      {contest.contestCode}
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/admin/contests/${encodeURIComponent(contest.contestCode)}`}
                        className="text-[var(--mars-primary)] hover:underline"
                      >
                        {contest.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {new Date(contest.startAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {new Date(contest.endAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="px-4 py-2.5">{contest.problemCount}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {contestStatusLabels[contest.status] ?? contest.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-lg border border-[var(--mars-border)] bg-white px-4 py-8 text-center text-sm">
            <p className="mb-3">尚無競賽。</p>
            <NewContestLink />
          </div>
        ))}
      {pageCount > 1 && (
        <nav
          aria-label="競賽分頁"
          className="mt-4 flex items-center justify-end gap-3 text-sm"
        >
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            上一頁
          </button>
          <span>
            第 {page} / {pageCount} 頁
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            下一頁
          </button>
        </nav>
      )}
    </main>
  );
}

function NewContestLink() {
  return (
    <Link
      href="/admin/contests/new"
      className="inline-flex h-9 items-center rounded-md bg-[var(--mars-action)] px-4 text-sm font-semibold text-[var(--mars-text-primary)]"
    >
      新增競賽
    </Link>
  );
}
