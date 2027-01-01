'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { API_BASE, authFetch, useSession } from '../auth/session-provider';
import {
  submissionStatusLabels,
  submissionStatusTone,
} from '../../lib/submission-status';

interface ContestSubmission {
  _id: string;
  status: string;
  submittedAt: string;
  problemId: { problemCode: string; title: string } | null;
  userId: { username: string } | null;
}

const PAGE_SIZE = 15;

export function ContestSubmissions({
  contestCode,
  problems,
}: {
  contestCode: string;
  problems: Array<{ label: string; problemCode: string }>;
}) {
  const { accessToken, user } = useSession();
  const isAdmin = user?.role === 'admin';
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [
      'submissions',
      'contest',
      contestCode,
      accessToken,
      isAdmin,
      page,
    ],
    enabled: Boolean(accessToken),
    placeholderData: keepPreviousData,
    refetchInterval: (result) =>
      result.state.data?.items.some(
        (item) => item.status === 'pending' || item.status === 'judging',
      )
        ? 3000
        : 15_000,
    queryFn: async () => {
      const search = new URLSearchParams({
        contestCode,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const response = await authFetch(
        `${API_BASE}${isAdmin ? '/admin/submissions' : '/submissions'}?${search}`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('無法載入提交紀錄。');
      return (await response.json()) as {
        items: ContestSubmission[];
        total: number;
      };
    },
  });
  const pageCount = Math.ceil((query.data?.total ?? 0) / PAGE_SIZE);
  return (
    <section id="submissions" className="mt-8 scroll-mt-20">
      <h2 className="mb-3 text-xl">{isAdmin ? '提交紀錄' : '我的提交'}</h2>
      {query.isPending && <p>正在載入提交紀錄…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data &&
        (query.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="bg-[var(--mars-surface)]">
                <tr>
                  <th className="px-4 py-3">提交 ID</th>
                  {isAdmin && <th className="px-4 py-3">使用者 ID</th>}
                  <th className="px-4 py-3">題目</th>
                  <th className="px-4 py-3">提交時間</th>
                  <th className="px-4 py-3">結果</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((item) => {
                  const label = problems.find(
                    (problem) =>
                      problem.problemCode === item.problemId?.problemCode,
                  )?.label;
                  return (
                    <tr
                      key={item._id}
                      className="border-t border-[var(--mars-border)]"
                    >
                      <td className="px-4 py-3 font-mono">
                        <Link
                          href={`/submissions/${item._id}`}
                          title={item._id}
                          className="text-[var(--mars-primary)] hover:underline"
                        >
                          #{item._id.slice(-8)}
                        </Link>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3">
                          {item.userId?.username ?? '—'}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        {label && `${label} · `}
                        {item.problemId?.title ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {new Date(item.submittedAt).toLocaleString('zh-TW')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${submissionStatusTone(item.status)}`}
                        >
                          {submissionStatusLabels[item.status] ?? item.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>尚無提交紀錄。</p>
        ))}
      {pageCount > 1 && (
        <nav
          aria-label="競賽提交分頁"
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
    </section>
  );
}
