'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  API_BASE,
  authFetch,
  useSession,
} from '../../../../../components/auth/session-provider';
import { MarkdownContent } from '../../../../../components/markdown-content';
import { CodeWorkbench } from '../../../../../components/submissions/code-workbench';

interface ContestProblem {
  label: string;
  problemCode: string;
  title: string;
  description: string;
  inputDescription: string;
  outputDescription: string;
  constraints: string;
  notes?: string;
  samples: Array<{ input: string; output: string }>;
  allowedLanguages: string[];
  timeLimitMs: number;
  memoryLimitKiB: number;
}

export default function ContestProblemPage() {
  const { id, label } = useParams<{ id: string; label: string }>();
  const { accessToken } = useSession();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchParams = useSearchParams();
  const openEditor = searchParams.get('editor') === '1';
  const [opened, setOpened] = useState(openEditor);
  const query = useQuery({
    queryKey: ['contest-problems', id, accessToken],
    enabled: Boolean(accessToken),
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/problems`,
        {
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入競賽題目。');
      return (await response.json()) as ContestProblem[];
    },
  });
  const problem = query.data?.find((item) => item.label === label);
  const ready = Boolean(problem);
  useEffect(() => {
    if (ready && openEditor && !dialogRef.current?.open)
      dialogRef.current?.showModal();
  }, [ready, openEditor]);
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <Link
        href={`/contests/${encodeURIComponent(id)}`}
        className="text-sm text-[var(--mars-primary)]"
      >
        ← 返回競賽
      </Link>
      {!accessToken && <p className="mt-6">登入並加入競賽後可查看題目。</p>}
      {query.isPending && accessToken && <p className="mt-6">正在載入題目…</p>}
      {query.isError && (
        <p role="alert" className="mt-6">
          無法載入競賽題目。
        </p>
      )}
      {query.data && !problem && <p className="mt-6">找不到此競賽題目。</p>}
      {problem && (
        <>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1>
                {problem.label} · {problem.title}
              </h1>
              <p className="mt-2 text-sm text-[var(--mars-text-secondary)]">
                時間 {problem.timeLimitMs} ms · 記憶體 {problem.memoryLimitKiB}{' '}
                KiB
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpened(true);
                dialogRef.current?.showModal();
              }}
              className="h-9 rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white"
            >
              提交程式碼
            </button>
          </div>
          <div className="mt-8 space-y-7">
            <section>
              <h2 className="mb-3 text-xl">題目敘述</h2>
              <MarkdownContent source={problem.description} />
            </section>
            <section>
              <h2 className="mb-3 text-xl">輸入</h2>
              <MarkdownContent source={problem.inputDescription} />
            </section>
            <section>
              <h2 className="mb-3 text-xl">輸出</h2>
              <MarkdownContent source={problem.outputDescription} />
            </section>
            {problem.constraints?.trim() && (
              <section>
                <h2 className="mb-3 text-xl">限制</h2>
                <MarkdownContent source={problem.constraints} />
              </section>
            )}
            {problem.samples.map((sample, index) => (
              <section key={index}>
                <h2 className="mb-3 text-xl">範例 {index + 1}</h2>
                <pre className="overflow-x-auto rounded-md bg-[var(--mars-surface)] p-3 text-sm">
                  {sample.input}
                </pre>
                <pre className="mt-2 overflow-x-auto rounded-md bg-[var(--mars-surface)] p-3 text-sm">
                  {sample.output}
                </pre>
              </section>
            ))}
            {problem.notes && (
              <section>
                <h2 className="mb-3 text-xl">備註</h2>
                <MarkdownContent source={problem.notes} />
              </section>
            )}
          </div>
          <dialog
            ref={dialogRef}
            aria-label="提交程式碼"
            className="mars-problem-dialog mars-problem-dialog-wide"
          >
            <div className="p-4 md:p-5">
              <div className="mb-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
                >
                  關閉視窗
                </button>
              </div>
              {opened && (
                <CodeWorkbench
                  key={problem.problemCode}
                  contestCode={id}
                  problemCode={problem.problemCode}
                  allowedLanguages={problem.allowedLanguages}
                  initialLanguage={searchParams.get('language') ?? undefined}
                  embedded
                />
              )}
            </div>
          </dialog>
        </>
      )}
    </main>
  );
}
