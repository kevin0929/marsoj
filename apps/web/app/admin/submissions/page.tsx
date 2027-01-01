'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  API_BASE,
  authFetch,
  useSession,
} from '../../../components/auth/session-provider';

interface Submission {
  _id: string;
  userId: { username: string; displayName: string };
  problemId: { problemCode: string; title: string };
  status: string;
  languageKey: string;
  submittedAt: string;
  contestId?: { contestCode: string; title: string } | null;
}

interface SubmissionPage {
  items: Submission[];
  total: number;
  page: number;
  pageSize: number;
}

const statusLabels: Record<string, string> = {
  pending: '等待評測',
  judging: '評測中',
  accepted: 'Accepted',
  wrong_answer: 'Wrong Answer',
  time_limit_exceeded: 'Time Limit Exceeded',
  memory_limit_exceeded: 'Memory Limit Exceeded',
  runtime_error: 'Runtime Error',
  compilation_error: 'Compilation Error',
  output_limit_exceeded: 'Output Limit Exceeded',
  internal_error: '評測系統錯誤',
};

export default function AdminSubmissionsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { accessToken, user, loading } = useSession();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [problemCode, setProblemCode] = useState('');
  const [draftCode, setDraftCode] = useState('');
  const [actionError, setActionError] = useState('');
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!loading && user?.role !== 'admin') router.replace('/');
  }, [loading, user, router]);
  const query = useQuery({
    queryKey: ['admin-submissions', accessToken, page, status, problemCode],
    enabled: Boolean(accessToken && user?.role === 'admin'),
    refetchInterval: (result) =>
      result.state.data?.items.some(
        (item) => item.status === 'pending' || item.status === 'judging',
      )
        ? 3000
        : 15_000,
    queryFn: async () => {
      const search = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        scope: 'all',
      });
      if (status) search.set('status', status);
      if (problemCode) search.set('problemCode', problemCode);
      const response = await authFetch(
        `${API_BASE}/admin/submissions?${search}`,
        {
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入提交紀錄。');
      return (await response.json()) as SubmissionPage;
    },
  });
  const rejudge = useMutation({
    mutationFn: async (id: string) => {
      const response = await authFetch(
        `${API_BASE}/admin/submissions/${id}/rejudge`,
        {
          method: 'POST',
        },
      );
      if (!response.ok) throw new Error('無法重新評測，請稍後再試。');
    },
    onSuccess: () => {
      setActionError('');
      void queryClient.invalidateQueries({ queryKey: ['admin-submissions'] });
    },
    onError: (error: Error) => setActionError(error.message),
  });
  if (loading || user?.role !== 'admin')
    return (
      <main className="mx-auto max-w-6xl px-4 py-6">正在確認管理員身分…</main>
    );
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h1>評測管理</h1>
        <span className="text-sm text-[var(--mars-text-secondary)]">
          {query.data?.total ?? 0} 筆
        </span>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setProblemCode(draftCode.trim());
          setPage(1);
        }}
        className="mb-4 flex flex-wrap gap-2 rounded-lg border border-[var(--mars-border)] bg-white p-3 text-sm"
      >
        <input
          aria-label="題號"
          placeholder="題號"
          value={draftCode}
          onChange={(event) => setDraftCode(event.target.value)}
          className="h-9 min-w-32 flex-1 rounded-md border border-[var(--mars-border)] px-3"
        />
        <select
          aria-label="結果"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-[var(--mars-border)] px-2"
        >
          <option value="">所有結果</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-9 rounded-md bg-[var(--mars-primary)] px-4 font-semibold text-white"
        >
          篩選提交
        </button>
      </form>
      {actionError && (
        <p role="alert" className="mb-3 text-sm text-[var(--mars-danger)]">
          {actionError}
        </p>
      )}
      {query.isPending && <p>正在載入提交紀錄…</p>}
      {query.isError && <p role="alert">無法載入提交紀錄。</p>}
      {query.data &&
        (query.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="bg-[var(--mars-surface)]">
                <tr>
                  <th className="px-4 py-2.5">提交時間</th>
                  <th className="px-4 py-2.5">使用者</th>
                  <th className="px-4 py-2.5">題目</th>
                  <th className="px-4 py-2.5">競賽</th>
                  <th className="px-4 py-2.5">語言</th>
                  <th className="px-4 py-2.5">結果</th>
                  <th className="px-4 py-2.5">操作</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((item) => (
                  <tr
                    key={item._id}
                    className="border-t border-[var(--mars-border)]"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {new Date(item.submittedAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="px-4 py-2.5">
                      {item.userId?.displayName ?? item.userId?.username ?? '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      {item.problemId?.problemCode ?? '—'}{' '}
                      {item.problemId?.title ?? ''}
                    </td>
                    <td className="px-4 py-2.5">
                      {item.contestId ? (
                        <Link
                          href={`/contests/${encodeURIComponent(item.contestId.contestCode)}`}
                          className="text-[var(--mars-primary)] hover:underline"
                        >
                          {item.contestId.title}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">{item.languageKey}</td>
                    <td className="px-4 py-2.5">
                      {statusLabels[item.status] ?? item.status}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        disabled={
                          rejudge.isPending ||
                          item.status === 'pending' ||
                          item.status === 'judging'
                        }
                        onClick={() => {
                          if (window.confirm('重新評測這筆提交？'))
                            rejudge.mutate(item._id);
                        }}
                        className="rounded-md border border-[var(--mars-border)] px-3 py-1.5 disabled:opacity-50"
                      >
                        重新評測
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>目前沒有提交紀錄。</p>
        ))}
      {query.data && query.data.total > query.data.pageSize && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="disabled:opacity-50"
          >
            上一頁
          </button>
          <span>第 {page} 頁</span>
          <button
            disabled={page * query.data.pageSize >= query.data.total}
            onClick={() => setPage(page + 1)}
            className="disabled:opacity-50"
          >
            下一頁
          </button>
        </div>
      )}
    </main>
  );
}
