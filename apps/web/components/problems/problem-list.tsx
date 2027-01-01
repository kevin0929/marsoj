'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { API_BASE, authFetch, useSession } from '../auth/session-provider';

interface ProblemSummary {
  _id: string;
  problemCode: string;
  title: string;
  tags: string[];
  difficulty: string;
  timeLimitMs: number;
  memoryLimitKiB: number;
}

export function ProblemList({ items }: { items: ProblemSummary[] }) {
  const { accessToken, user } = useSession();
  const problemIds = items.map((problem) => problem._id).join(',');
  const solved = useQuery({
    queryKey: ['solved-problems', user?.id, problemIds],
    enabled: Boolean(accessToken && problemIds),
    queryFn: async () => {
      const query = new URLSearchParams({ problemIds });
      const response = await authFetch(
        `${API_BASE}/submissions/solved-problems?${query}`,
        {
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入個人解題狀態。');
      return (await response.json()) as { problemIds: string[] };
    },
  });
  const solvedIds = new Set(solved.data?.problemIds ?? []);

  return (
    <>
      {solved.isError && (
        <p role="alert" className="px-4 py-2 text-sm text-[var(--mars-danger)]">
          無法載入個人解題狀態。
        </p>
      )}
      <ul>
        {items.map((problem) => (
          <li key={problem._id}>
            <Link
              href={`/problems/${encodeURIComponent(problem.problemCode)}`}
              className="grid grid-cols-[1rem_minmax(0,1fr)] gap-2 border-b border-[var(--mars-border)] px-4 py-3 transition last:border-b-0 hover:bg-[var(--mars-surface)] md:grid-cols-[1rem_5rem_minmax(0,1fr)_minmax(0,1fr)_5rem_8rem] md:items-center md:gap-3"
            >
              <span className="flex items-center justify-center">
                {solvedIds.has(problem._id) && (
                  <svg
                    aria-label="已解出"
                    role="img"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 text-[var(--mars-success)]"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                )}
              </span>
              <span className="font-mono text-sm text-[var(--mars-text-secondary)]">
                {problem.problemCode}
              </span>
              <span className="col-span-2 font-semibold md:col-span-1">
                {problem.title}
              </span>
              <span
                className="col-span-2 flex flex-wrap gap-1.5 md:col-span-1"
                aria-label="標籤"
              >
                {problem.tags?.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-[var(--mars-border)] bg-[var(--mars-surface)] px-2 py-0.5 text-xs text-[var(--mars-text-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              </span>
              <span className="col-span-2 text-sm capitalize md:col-span-1">
                {problem.difficulty}
              </span>
              <span className="col-span-2 text-sm text-[var(--mars-text-secondary)] md:col-span-1">
                {problem.timeLimitMs} ms ·{' '}
                {Math.ceil(problem.memoryLimitKiB / 1024)} MiB
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
