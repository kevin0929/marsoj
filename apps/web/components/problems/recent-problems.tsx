'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { authGet } from '../../lib/session-client';

interface RecentPage {
  items: Array<{ problemCode: string; title: string; difficulty: string }>;
}

export function RecentProblems() {
  const { data: problems } = useQuery({
    queryKey: ['recent-problems'],
    queryFn: () => authGet<RecentPage>('/problems?page=1&pageSize=3'),
  });
  if (!problems?.items.length) return null;
  return (
    <section className="mt-7" aria-label="最近題目">
      <h2 className="mb-3 text-lg">最近題目</h2>
      <div className="overflow-hidden rounded-lg border border-[var(--mars-border)] bg-white">
        {problems.items.map((problem) => (
          <Link
            key={problem.problemCode}
            href={`/problems/${encodeURIComponent(problem.problemCode)}`}
            className="flex items-center gap-4 border-b border-[var(--mars-border)] px-4 py-3 text-sm last:border-0 hover:bg-[var(--mars-surface)]"
          >
            <span className="w-20 font-mono text-[var(--mars-text-secondary)]">
              {problem.problemCode}
            </span>
            <span className="flex-1 font-medium">{problem.title}</span>
            <span className="capitalize text-[var(--mars-text-secondary)]">
              {problem.difficulty}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
