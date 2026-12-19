import Link from 'next/link';
import { apiGet } from '../lib/api';

export default async function HomePage() {
  const problems = await apiGet<{
    items: Array<{ problemCode: string; title: string; difficulty: string }>;
  }>('/problems?page=1&pageSize=3');
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1>Mars Online Judge</h1>
        <Link
          href="/problems"
          className="inline-flex h-9 items-center rounded-md bg-[var(--mars-action)] px-4 text-sm font-semibold text-[var(--mars-text-primary)] transition hover:brightness-95"
        >
          瀏覽題目
        </Link>
      </div>
      <section className="grid gap-4 md:grid-cols-2" aria-label="快速導覽">
        <Link
          href="/problems"
          className="group rounded-lg border border-[var(--mars-border)] bg-white p-5 transition hover:border-[var(--mars-primary)] hover:shadow-sm md:p-6"
        >
          <span className="mb-4 grid size-9 place-items-center rounded-lg bg-[var(--mars-surface)] text-[var(--mars-primary)]">
            <NavBookIcon />
          </span>
          <h2 className="text-xl">題目集</h2>
          <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--mars-primary)]">
            瀏覽題目 <span aria-hidden="true">→</span>
          </span>
        </Link>
        <Link
          href="/submissions"
          className="group rounded-lg border border-[var(--mars-border)] bg-white p-5 transition hover:border-[var(--mars-primary)] hover:shadow-sm md:p-6"
        >
          <span className="mb-4 grid size-9 place-items-center rounded-lg bg-[var(--mars-surface)] text-[var(--mars-primary)]">
            <NavCodeIcon />
          </span>
          <h2 className="text-xl">提交紀錄</h2>
          <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--mars-primary)]">
            查看紀錄 <span aria-hidden="true">→</span>
          </span>
        </Link>
      </section>
      {problems?.items.length ? (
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
      ) : null}
    </main>
  );
}

function NavBookIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v20H7.5A2.5 2.5 0 0 1 5 19.5z" />
      <path d="M5 18a2 2 0 0 1 2-2h13M9 6h6" />
    </svg>
  );
}

function NavCodeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14" />
    </svg>
  );
}
