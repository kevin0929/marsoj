import Link from 'next/link';
import { apiGet } from '../../lib/api';

interface ProblemSummary {
  _id: string;
  problemCode: string;
  title: string;
  tags: string[];
  difficulty: string;
  timeLimitMs: number;
  memoryLimitKiB: number;
}

interface ProblemPage {
  items: ProblemSummary[];
  page: number;
  pageSize: number;
  total: number;
}

export default async function ProblemsPage({
  searchParams,
}: PageProps<'/problems'>) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'tag', 'difficulty']) {
    const value = params[key];
    if (typeof value === 'string' && value) query.set(key, value);
  }
  const result = await apiGet<ProblemPage>(
    `/problems${query.size ? `?${query.toString()}` : ''}`,
  );
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h1>題目集</h1>
        </div>
        <span className="text-sm font-medium text-[var(--mars-text-secondary)]">
          共 {result?.total ?? 0} 題
        </span>
      </div>
      <form
        action="/problems"
        className="mb-5 grid gap-3 rounded-xl border border-[var(--mars-border)] bg-white p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(9rem,14rem)_minmax(9rem,12rem)_auto] md:items-end"
      >
        <label className="sr-only" htmlFor="problem-search">
          搜尋題號或名稱
        </label>
        <input
          id="problem-search"
          name="q"
          defaultValue={params.q}
          placeholder="搜尋題號或名稱"
          className="h-9 rounded-lg border border-[var(--mars-border)] bg-white px-3 outline-none transition focus:border-[var(--mars-primary)]"
        />
        <label className="sr-only" htmlFor="problem-tag">
          標籤
        </label>
        <input
          id="problem-tag"
          name="tag"
          defaultValue={params.tag}
          placeholder="標籤"
          className="h-9 rounded-lg border border-[var(--mars-border)] bg-white px-3 outline-none transition focus:border-[var(--mars-primary)]"
        />
        <label className="sr-only" htmlFor="problem-difficulty">
          難度
        </label>
        <select
          id="problem-difficulty"
          name="difficulty"
          defaultValue={params.difficulty ?? ''}
          className="h-9 rounded-lg border border-[var(--mars-border)] bg-white px-3 outline-none transition focus:border-[var(--mars-primary)]"
        >
          <option value="">所有難度</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <button
          type="submit"
          className="h-9 rounded-lg bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110"
        >
          搜尋題目
        </button>
      </form>
      {result?.items.length ? (
        <div className="overflow-hidden rounded-xl border border-[var(--mars-border)] bg-white">
          <div className="hidden grid-cols-[7rem_minmax(12rem,1fr)_9rem_15rem] gap-4 bg-[var(--mars-surface)] px-4 py-2 text-sm font-bold uppercase tracking-wide md:grid">
            <span>題號</span>
            <span>名稱</span>
            <span>難度</span>
            <span>限制</span>
          </div>
          <ul>
            {result.items.map((problem) => (
              <li key={problem._id}>
                <Link
                  href={`/problems/${encodeURIComponent(problem.problemCode)}`}
                  className="grid gap-2 border-b border-[var(--mars-border)] px-4 py-3 transition last:border-b-0 hover:bg-[#f8fafc] md:grid-cols-[7rem_minmax(12rem,1fr)_9rem_15rem] md:items-center md:gap-4"
                >
                  <span className="font-mono text-sm text-[var(--mars-text-secondary)]">
                    {problem.problemCode}
                  </span>
                  <span className="font-semibold">{problem.title}</span>
                  <span className="text-sm capitalize">
                    {problem.difficulty}
                  </span>
                  <span className="text-sm text-[var(--mars-text-secondary)]">
                    {problem.timeLimitMs} ms ·{' '}
                    {Math.ceil(problem.memoryLimitKiB / 1024)} MiB
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--mars-border)] bg-white px-6 py-12 text-center">
          <p className="text-[var(--mars-text-secondary)]">
            目前沒有可瀏覽的題目。
          </p>
          <Link
            href="/problems"
            className="mt-5 inline-flex h-10 items-center rounded-md bg-[var(--mars-primary)] px-5 text-sm font-semibold text-white"
          >
            清除篩選
          </Link>
        </div>
      )}
    </main>
  );
}
