'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  API_BASE,
  authFetch,
  useSession,
} from '../../../components/auth/session-provider';

interface SubmissionDetail {
  _id: string;
  status: string;
  sourceCode: string;
  languageKey: string;
  languageVersion: string;
  submittedAt: string;
  judgedAt?: string;
  executionTimeMs?: number;
  memoryUsageKiB?: number;
  testcaseResults: Array<{
    testcaseNumber: number;
    status: string;
    executionTimeMs?: number;
    memoryUsageKiB?: number;
  }>;
  userId: { _id?: string; username: string } | null;
  contest?: { contestCode: string; title: string; label?: string };
  problemId: { problemCode: string; title: string };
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
  not_run: '未執行',
};

export default function SubmissionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const isAdmin = user?.role === 'admin';
  const query = useQuery({
    queryKey: ['submissions', id, isAdmin],
    enabled: Boolean(accessToken && id),
    refetchInterval: (result) =>
      result.state.data?.status === 'pending' ||
      result.state.data?.status === 'judging'
        ? 1500
        : false,
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}${isAdmin ? '/admin/submissions' : '/submissions'}/${id}`,
        {
          cache: 'no-store',
        },
      );
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? '找不到這筆提交紀錄。'
            : '無法載入提交結果。',
        );
      return (await response.json()) as SubmissionDetail;
    },
  });
  useEffect(() => {
    if (!loading && (!accessToken || !user)) router.replace('/login');
  }, [loading, accessToken, user, router]);

  if (loading || !accessToken)
    return (
      <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
        正在載入提交結果…
      </main>
    );
  if (query.isError)
    return (
      <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
        <p role="alert">{query.error.message}</p>
      </main>
    );
  if (!query.data)
    return (
      <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
        正在載入提交結果…
      </main>
    );
  const submission = query.data;
  const contestPath =
    submission.contest &&
    `/contests/${encodeURIComponent(submission.contest.contestCode)}`;
  const editorPath = !contestPath
    ? `/problems/${encodeURIComponent(submission.problemId.problemCode)}`
    : submission.contest?.label && submission.userId?._id === user?.id
      ? `${contestPath}/problems/${submission.contest.label}`
      : undefined;
  function loadSourceCode() {
    if (!user) return;
    const key = `mars-draft:${user.id}:${submission.problemId.problemCode}:${submission.languageKey}`;
    window.localStorage.setItem(key, submission.sourceCode);
    router.push(
      `${editorPath}?editor=1&language=${encodeURIComponent(submission.languageKey)}`,
    );
  }
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href={contestPath ? `${contestPath}#submissions` : '/submissions'}
            className="text-sm font-medium text-[var(--mars-primary)] hover:underline"
          >
            ← {submission.contest?.title ?? '提交紀錄'}
          </Link>
          <h1 className="mt-3">提交結果</h1>
          <p className="mt-1 font-mono text-sm text-[var(--mars-text-secondary)]">
            #{submission._id}
          </p>
        </div>
        <p
          className={`rounded-full px-3 py-1 text-sm font-semibold ${statusTone(submission.status)}`}
        >
          {labels[submission.status] ?? submission.status}
        </p>
      </div>
      <dl className="mt-4 grid gap-4 rounded-lg border border-[var(--mars-border)] bg-white p-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <dt className="text-[var(--mars-text-secondary)]">使用者 ID</dt>
          <dd>{submission.userId?.username ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-[var(--mars-text-secondary)]">語言</dt>
          <dd>
            {submission.languageKey} {submission.languageVersion}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--mars-text-secondary)]">提交時間</dt>
          <dd>{new Date(submission.submittedAt).toLocaleString('zh-TW')}</dd>
        </div>
        <div>
          <dt className="text-[var(--mars-text-secondary)]">時間</dt>
          <dd>{submission.executionTimeMs ?? '—'} ms</dd>
        </div>
        <div>
          <dt className="text-[var(--mars-text-secondary)]">記憶體</dt>
          <dd>{submission.memoryUsageKiB ?? '—'} KiB</dd>
        </div>
      </dl>
      <section className="mt-4 overflow-hidden rounded-lg border border-[var(--mars-border)] bg-white">
        <h2 className="border-b border-[var(--mars-border)] px-4 py-3 text-lg">
          測資結果
        </h2>
        <ol className="divide-y divide-[var(--mars-border)]">
          {submission.testcaseResults.map((result) => (
            <li
              key={result.testcaseNumber}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm"
            >
              <span>測資 {result.testcaseNumber}</span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${statusTone(result.status)}`}
              >
                {labels[result.status] ?? result.status}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-4 overflow-hidden rounded-lg border border-[var(--mars-border)] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mars-border)] px-4 py-3">
          <h2 className="text-lg">原始碼</h2>
          {editorPath && (
            <button
              type="button"
              onClick={loadSourceCode}
              className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
            >
              載入至題目編輯器
            </button>
          )}
        </div>
        <pre className="m-4 max-h-[40rem] overflow-auto rounded-lg bg-[#172536] p-4 text-sm leading-6 text-white">
          <code>{submission.sourceCode}</code>
        </pre>
      </section>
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
