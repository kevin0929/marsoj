import Link from 'next/link';
import { RecentProblems } from '../components/problems/recent-problems';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <h1 className="mb-6">Mars Online Judge</h1>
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
          href="/contests"
          className="group rounded-lg border border-[var(--mars-border)] bg-white p-5 transition hover:border-[var(--mars-primary)] hover:shadow-sm md:p-6"
        >
          <span className="mb-4 grid size-9 place-items-center rounded-lg bg-[var(--mars-surface)] text-[var(--mars-primary)]">
            <TrophyIcon />
          </span>
          <h2 className="text-xl">競賽</h2>
          <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--mars-primary)]">
            查看競賽 <span aria-hidden="true">→</span>
          </span>
        </Link>
      </section>
      <RecentProblems />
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

function TrophyIcon() {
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
      <path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v1a4 4 0 0 0 4 4m10-5h4v1a4 4 0 0 1-4 4m-5 4v4m-4 3h8m-6 0v-3h4v3" />
    </svg>
  );
}
