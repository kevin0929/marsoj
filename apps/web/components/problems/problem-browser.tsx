'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Form from 'next/form';
import Link from 'next/link';
import { authGet } from '../../lib/session-client';
import { ProblemList } from './problem-list';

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

export type ProblemFilters = Record<string, string | string[] | undefined>;

export function ProblemBrowser({ params }: { params: ProblemFilters }) {
  const query = new URLSearchParams();
  for (const key of ['q', 'tag', 'difficulty']) {
    const value = params[key];
    if (typeof value === 'string' && value) query.set(key, value);
  }
  const requestedPage =
    typeof params.page === 'string' && /^[1-9]\d*$/.test(params.page)
      ? Number(params.page)
      : 1;
  query.set(
    'page',
    String(Number.isSafeInteger(requestedPage) ? requestedPage : 1),
  );
  const search = query.toString();
  const { data: result, isError } = useQuery({
    queryKey: ['problems', search],
    queryFn: () => authGet<ProblemPage>(`/problems?${search}`),
    placeholderData: keepPreviousData,
  });
  const text = (key: string) => {
    const value = params[key];
    return typeof value === 'string' ? value : '';
  };
  const currentPage = result?.page ?? 1;
  const pageCount = Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 20));
  const pageHref = (page: number) => {
    const nextQuery = new URLSearchParams(query);
    nextQuery.set('page', String(page));
    return `/problems?${nextQuery.toString()}`;
  };
  const visiblePages = Array.from(
    new Set([1, currentPage - 1, currentPage, currentPage + 1, pageCount]),
  )
    .filter((page) => page >= 1 && page <= pageCount)
    .sort((a, b) => a - b);
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h1>題目集</h1>
        </div>
        <span className="text-sm font-medium text-[var(--mars-text-secondary)]">
          {result && `共 ${result.total} 題`}
        </span>
      </div>
      <nav
        aria-label="APCS 練習級別"
        className="mb-4 flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="mr-1 font-medium">APCS 建議練習順序</span>
        {['全部', '初級', '中級', '中高級', '高級'].map((level) => {
          const tag = level === '全部' ? '' : level;
          const active = text('tag') === tag;
          const next = new URLSearchParams(query);
          next.delete('page');
          if (tag) next.set('tag', tag);
          else next.delete('tag');
          return (
            <Link
              key={level}
              href={`/problems?${next.toString()}`}
              aria-current={active ? 'page' : undefined}
              className={`rounded-lg border px-3 py-1.5 ${
                active
                  ? 'border-[var(--mars-primary)] bg-[var(--mars-primary)] text-white'
                  : 'border-[var(--mars-border)] bg-white hover:bg-[var(--mars-surface)]'
              }`}
            >
              {level}
            </Link>
          );
        })}
      </nav>
      <Form
        key={search}
        action="/problems"
        className="mb-5 grid gap-3 rounded-xl border border-[var(--mars-border)] bg-white p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(9rem,14rem)_minmax(9rem,12rem)_auto] md:items-end"
      >
        <label className="sr-only" htmlFor="problem-search">
          搜尋題號或名稱
        </label>
        <input
          id="problem-search"
          name="q"
          defaultValue={text('q')}
          placeholder="搜尋題號或名稱"
          className="h-9 rounded-lg border border-[var(--mars-border)] bg-white px-3 outline-none transition focus:border-[var(--mars-primary)]"
        />
        <label className="sr-only" htmlFor="problem-tag">
          標籤
        </label>
        <input
          id="problem-tag"
          name="tag"
          defaultValue={text('tag')}
          placeholder="標籤"
          className="h-9 rounded-lg border border-[var(--mars-border)] bg-white px-3 outline-none transition focus:border-[var(--mars-primary)]"
        />
        <label className="sr-only" htmlFor="problem-difficulty">
          難度
        </label>
        <select
          id="problem-difficulty"
          name="difficulty"
          defaultValue={text('difficulty')}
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
      </Form>
      {isError ? (
        <p role="alert" className="py-12 text-center">
          目前無法載入資料，請重新整理。
        </p>
      ) : !result ? (
        <p role="status" className="py-12 text-center text-sm">
          正在載入題目…
        </p>
      ) : result.items.length ? (
        <div className="overflow-hidden rounded-xl border border-[var(--mars-border)] bg-white">
          <div className="hidden grid-cols-[1rem_5rem_minmax(0,1fr)_minmax(0,1fr)_5rem_8rem] gap-3 bg-[var(--mars-surface)] px-4 py-2 text-sm font-bold uppercase tracking-wide md:grid">
            <span>
              <span className="sr-only">完成狀態</span>
            </span>
            <span>題號</span>
            <span>名稱</span>
            <span>標籤</span>
            <span>難度</span>
            <span>限制</span>
          </div>
          <ProblemList items={result.items} />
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
      {pageCount > 1 && (
        <nav
          aria-label="題目分頁"
          className="mt-5 flex max-w-full items-center justify-start gap-2 overflow-x-auto text-sm sm:justify-center"
        >
          {currentPage > 1 ? (
            <Link
              href={pageHref(currentPage - 1)}
              className="rounded-lg border border-[var(--mars-border)] px-3 py-2 hover:bg-[var(--mars-surface)]"
            >
              上一頁
            </Link>
          ) : (
            <span className="rounded-lg border border-[var(--mars-border)] px-3 py-2 opacity-50">
              上一頁
            </span>
          )}
          <div className="flex items-center gap-1">
            {visiblePages.map((page, index) => (
              <span key={page} className="flex items-center gap-1">
                {index > 0 && page - visiblePages[index - 1] > 1 && (
                  <span aria-hidden="true" className="px-1">
                    …
                  </span>
                )}
                <Link
                  href={pageHref(page)}
                  aria-label={`第 ${page} 頁`}
                  aria-current={page === currentPage ? 'page' : undefined}
                  className={`inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg border px-2 ${page === currentPage ? 'border-[var(--mars-primary)] bg-[var(--mars-primary)] text-white' : 'border-[var(--mars-border)] hover:bg-[var(--mars-surface)]'}`}
                >
                  {page}
                </Link>
              </span>
            ))}
          </div>
          <span
            aria-live="polite"
            className="hidden whitespace-nowrap sm:inline"
          >
            第 {currentPage} / {pageCount} 頁
          </span>
          {currentPage < pageCount ? (
            <Link
              href={pageHref(currentPage + 1)}
              className="rounded-lg border border-[var(--mars-border)] px-3 py-2 hover:bg-[var(--mars-surface)]"
            >
              下一頁
            </Link>
          ) : (
            <span className="rounded-lg border border-[var(--mars-border)] px-3 py-2 opacity-50">
              下一頁
            </span>
          )}
        </nav>
      )}
    </main>
  );
}
