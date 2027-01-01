import { notFound } from 'next/navigation';
import { apiGet } from '../../../lib/api';
import { MarkdownContent } from '../../../components/markdown-content';
import { ProblemPanels } from '../../../components/submissions/problem-panels';

interface Problem {
  problemCode: string;
  title: string;
  description: string;
  inputDescription: string;
  outputDescription: string;
  constraints: string;
  samples: Array<{ input: string; output: string; explanation?: string }>;
  notes?: string;
  tags: string[];
  difficulty: string;
  timeLimitMs: number;
  memoryLimitKiB: number;
  allowedLanguages: string[];
}

interface Statistics {
  totalSubmissions: number;
  acceptedSubmissions: number;
  solvedUsers: number;
  acceptanceRate: number | null;
}

export default async function ProblemDetailPage({
  params,
}: PageProps<'/problems/[id]'>) {
  const { id } = await params;
  const problem = await apiGet<Problem>(`/problems/${encodeURIComponent(id)}`);
  if (!problem) notFound();
  const stats = await apiGet<Statistics>(
    `/problems/${encodeURIComponent(problem.problemCode)}/stats`,
  ).catch(() => null);

  return (
    <main className="mx-auto min-w-0 max-w-[90rem] px-4 py-6 md:px-8">
      <header className="grid gap-4 border-b border-[var(--mars-border)] pb-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <div className="min-w-0">
          <p className="font-mono text-sm text-[var(--mars-text-secondary)]">
            Problem #{problem.problemCode}
          </p>
          <h1 className="mt-2 break-words text-2xl md:text-3xl">
            {problem.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-sky-100 px-3 py-1 font-medium text-sky-900">
              {problem.difficulty}
            </span>
            {problem.tags.map((tag) => (
              <span
                className="rounded-full bg-[var(--mars-surface)] px-3 py-1 text-[var(--mars-text-secondary)]"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3 xl:justify-end">
          <div className="border-r border-[var(--mars-border)] px-4 text-center">
            <p className="text-sm text-[var(--mars-text-secondary)]">
              時間限制
            </p>
            <p className="text-lg font-semibold">
              {problem.timeLimitMs}
              <span className="ml-1 text-sm font-normal">ms</span>
            </p>
          </div>
          <div className="px-4 text-center">
            <p className="text-sm text-[var(--mars-text-secondary)]">
              記憶體限制
            </p>
            <p className="text-lg font-semibold">
              {Math.ceil(problem.memoryLimitKiB / 1024)}
              <span className="ml-1 text-sm font-normal">MiB</span>
            </p>
          </div>
          <ProblemPanels
            problemCode={problem.problemCode}
            allowedLanguages={problem.allowedLanguages}
            stats={stats}
          />
        </div>
      </header>

      <article className="min-w-0 max-w-[90rem] py-6 text-base leading-7 text-[var(--mars-text-secondary)] md:py-8">
        <section className="pb-2">
          <h2 className="mb-3 text-2xl text-[var(--mars-text-primary)]">
            Description
          </h2>
          <MarkdownContent source={problem.description} />
        </section>
        <section className="mt-9">
          <h2 className="mb-3 text-xl text-[var(--mars-text-primary)]">
            Input
          </h2>
          <MarkdownContent source={problem.inputDescription} />
        </section>
        <section className="mt-9">
          <h2 className="mb-3 text-xl text-[var(--mars-text-primary)]">
            Output
          </h2>
          <MarkdownContent source={problem.outputDescription} />
        </section>
        {problem.constraints?.trim() && (
          <section className="mt-9">
            <h2 className="mb-3 text-xl text-[var(--mars-text-primary)]">
              限制
            </h2>
            <MarkdownContent source={problem.constraints} />
          </section>
        )}
        {problem.samples.map((sample, index) => (
          <section
            className="mt-9"
            key={`${problem.problemCode}-sample-${index}`}
          >
            <h2 className="mb-3 text-xl text-[var(--mars-text-primary)]">
              範例 {index + 1}
            </h2>
            {sample.explanation && (
              <MarkdownContent source={sample.explanation} />
            )}
            <div className="mt-4 grid min-w-0 gap-4 md:grid-cols-2">
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold text-[var(--mars-text-primary)]">
                  輸入
                </h3>
                <pre className="min-h-20 overflow-auto rounded-md bg-[var(--mars-surface)] p-4 text-sm leading-6">
                  <code>{sample.input}</code>
                </pre>
              </div>
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold text-[var(--mars-text-primary)]">
                  輸出
                </h3>
                <pre className="min-h-20 overflow-auto rounded-md bg-[var(--mars-surface)] p-4 text-sm leading-6">
                  <code>{sample.output}</code>
                </pre>
              </div>
            </div>
          </section>
        ))}
        {problem.notes && (
          <section className="mt-9">
            <h2 className="mb-3 text-xl text-[var(--mars-text-primary)]">
              備註
            </h2>
            <MarkdownContent source={problem.notes} />
          </section>
        )}
      </article>
    </main>
  );
}
