'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { API_BASE, useSession } from '../../components/auth/session-provider';

interface SubmissionSummary {
  _id: string;
  status: string;
  languageKey: string;
  languageVersion: string;
  submittedAt: string;
  problemId: { problemCode: string; title: string };
}

interface SubmissionPage {
  items: SubmissionSummary[];
  page: number;
  pageSize: number;
  total: number;
}

const labels: Record<string, string> = {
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

export default function SubmissionHistoryPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [page, setPage] = useState(1);
  const [draftCode, setDraftCode] = useState('');
  const [filters, setFilters] = useState({
    problemCode: '',
    status: '',
    language: '',
  });
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFilters({
      problemCode: String(data.get('problemCode') ?? '').trim(),
      status: String(data.get('status') ?? ''),
      language: String(data.get('language') ?? ''),
    });
    setPage(1);
  }
  const query = useQuery({
    queryKey: ['submissions', accessToken, page, filters],
    enabled: Boolean(accessToken),
    refetchInterval: 3000,
    queryFn: async () => {
      const search = new URLSearchParams({
        page: String(page),
        pageSize: '20',
      });
      if (filters.problemCode) search.set('problemCode', filters.problemCode);
      if (filters.status) search.set('status', filters.status);
      if (filters.language) search.set('language', filters.language);
      const response = await fetch(`${API_BASE}/submissions?${search}`, {
        headers: { authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('無法載入提交紀錄。');
      return (await response.json()) as SubmissionPage;
    },
  });
  useEffect(() => {
    if (!loading && (!accessToken || !user)) router.replace('/login');
  }, [loading, accessToken, user, router]);

  if (loading || !accessToken)
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">正在載入提交紀錄…</main>
    );
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h1>提交紀錄</h1>
        <span className="text-sm text-[var(--mars-text-secondary)]">
          {query.data?.total ?? 0} 筆
        </span>
      </div>
      {query.isError && (
        <p role="alert" className="mt-5 text-[var(--mars-danger)]">
          {query.error.message}
        </p>
      )}
      <form
        onSubmit={applyFilters}
        className="mb-4 grid gap-2 rounded-lg border border-[var(--mars-border)] bg-white p-3 text-sm sm:grid-cols-[minmax(8rem,1fr)_10rem_8rem_auto]"
      >
        <label>
          <span className="sr-only">題號</span>
          <input
            name="problemCode"
            value={draftCode}
            onChange={(event) => setDraftCode(event.target.value)}
            placeholder="題號"
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
          />
        </label>
        <label>
          <span className="sr-only">結果</span>
          <select
            name="status"
            defaultValue=""
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-2"
          >
            <option value="">所有結果</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">語言</span>
          <select
            name="language"
            defaultValue=""
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-2"
          >
            <option value="">所有語言</option>
            <option value="c">C</option>
            <option value="cpp">C++</option>
            <option value="python">Python</option>
            <option value="java">Java</option>
          </select>
        </label>
        <button
          type="submit"
          className="h-9 rounded-md bg-[var(--mars-primary)] px-4 font-semibold text-white"
        >
          篩選提交
        </button>
      </form>
      {query.isPending ? (
        <p className="mt-4 text-sm text-[var(--mars-text-secondary)]">
          正在載入提交紀錄…
        </p>
      ) : query.data?.items.length ? (
        <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-[var(--mars-surface)] text-xs font-bold uppercase tracking-wide">
              <tr>
                <th className="px-4 py-2.5">結果</th>
                <th className="px-4 py-2.5">題目</th>
                <th className="px-4 py-2.5">語言</th>
                <th className="px-4 py-2.5">提交時間</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((submission) => (
                <tr
                  key={submission._id}
                  className="border-t border-[var(--mars-border)] transition hover:bg-[#f8fafc]"
                >
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/submissions/${submission._id}`}
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusTone(submission.status)}`}
                    >
                      {labels[submission.status] ?? submission.status}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/problems/${submission.problemId.problemCode}`}
                    >
                      {submission.problemId.problemCode} ·{' '}
                      {submission.problemId.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    {submission.languageKey} {submission.languageVersion}
                  </td>
                  <td className="px-4 py-2.5">
                    {new Date(submission.submittedAt).toLocaleString('zh-TW')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-[var(--mars-border)] bg-white p-6 text-center">
          <p>
            {filters.problemCode || filters.status || filters.language
              ? '沒有符合條件的提交紀錄。'
              : '尚無提交紀錄。'}
          </p>
          <Link
            href="/problems"
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-[var(--mars-primary)] px-4 text-white"
          >
            瀏覽題目
          </Link>
        </div>
      )}
      {query.data && query.data.total > 20 && (
        <nav
          aria-label="提交分頁"
          className="mt-4 flex items-center justify-end gap-3 text-sm"
        >
          <button
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            上一頁
          </button>
          <span>第 {page} 頁</span>
          <button
            disabled={page * 20 >= query.data.total}
            onClick={() => setPage((value) => value + 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            下一頁
          </button>
        </nav>
      )}
    </main>
  );
}

function statusTone(status: string) {
  if (status === 'accepted') return 'bg-green-100 text-green-800';
  if (status === 'pending' || status === 'judging')
    return 'bg-blue-100 text-blue-800';
  if (status === 'time_limit_exceeded' || status === 'memory_limit_exceeded')
    return 'bg-amber-100 text-amber-900';
  if (status === 'internal_error') return 'bg-gray-200 text-gray-800';
  return 'bg-red-100 text-red-800';
}
