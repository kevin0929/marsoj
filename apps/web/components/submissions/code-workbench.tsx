'use client';

import Editor from '@monaco-editor/react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { useEffect, useState } from 'react';
import {
  API_BASE,
  API_ORIGIN,
  authFetch,
  getAccessToken,
  useSession,
} from '../auth/session-provider';

interface Language {
  key: string;
  displayName: string;
  version: string;
}

interface JudgeResult {
  id?: string;
  _id?: string;
  status: string;
  executionTimeMs?: number;
  memoryUsageKiB?: number;
  testcaseResults?: Array<{
    testcaseNumber: number;
    status: string;
    executionTimeMs?: number;
    memoryUsageKiB?: number;
  }>;
}

interface QueuedResult {
  id: string;
  status: string;
}

interface Props {
  problemCode: string;
  contestCode?: string;
  allowedLanguages: string[];
  initialLanguage?: string;
  embedded?: boolean;
}

const templates: Record<string, string> = {
  c: '#include <stdio.h>\n\nint main(void) {\n    return 0;\n}\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n',
  python:
    'import sys\n\n\ndef main():\n    data = sys.stdin.read().split()\n\n\nif __name__ == "__main__":\n    main()\n',
  java: 'import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n    }\n}\n',
};

const statusLabels: Record<string, string> = {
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

export function CodeWorkbench({
  problemCode,
  contestCode,
  allowedLanguages,
  initialLanguage,
  embedded = false,
}: Props) {
  const { accessToken, user, loading } = useSession();
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState(
    initialLanguage ?? allowedLanguages[0] ?? 'cpp',
  );
  const [sourceCode, setSourceCode] = useState(templates[language] ?? '');
  const [submissionId, setSubmissionId] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(true);
  const [fontSize, setFontSize] = useState(14);
  const [error, setError] = useState('');

  const languages = useQuery({
    queryKey: ['languages', accessToken],
    enabled: Boolean(accessToken),
    queryFn: async () => {
      const response = await fetch(`${API_BASE}/languages`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('無法載入可用語言。');
      return (await response.json()) as Language[];
    },
  });
  const availableLanguages = (languages.data ?? []).filter((item) =>
    allowedLanguages.includes(item.key),
  );

  const activeLanguage =
    availableLanguages.find((item) => item.key === language)?.key ??
    availableLanguages[0]?.key ??
    language;

  useEffect(() => {
    if (!user) return;
    const key = `mars-draft:${user.id}:${problemCode}:${activeLanguage}`;
    const timer = setTimeout(() => {
      const draft = window.localStorage.getItem(key);
      setSourceCode(draft ?? templates[activeLanguage] ?? '');
    }, 0);
    return () => clearTimeout(timer);
  }, [user, problemCode, activeLanguage]);

  useEffect(() => {
    if (!user) return;
    const key = `mars-draft:${user.id}:${problemCode}:${activeLanguage}`;
    const timer = setTimeout(() => {
      window.localStorage.setItem(key, sourceCode);
      setSaved(true);
    }, 500);
    return () => clearTimeout(timer);
  }, [user, problemCode, activeLanguage, sourceCode]);

  useEffect(() => {
    if (saved) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const warnForLink = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest('a[href]');
      if (!anchor) return;
      const destination = new URL((anchor as HTMLAnchorElement).href);
      if (
        destination.origin !== window.location.origin ||
        destination.href === window.location.href
      )
        return;
      if (!window.confirm('草稿尚未儲存，確定離開？')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    document.addEventListener('click', warnForLink, true);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeLeave);
      document.removeEventListener('click', warnForLink, true);
    };
  }, [saved]);

  const resultQuery = useQuery({
    queryKey: ['submissions', submissionId, user?.id],
    enabled: Boolean(accessToken && submissionId),
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}/submissions/${submissionId}`,
        {
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入評測結果。');
      return (await response.json()) as JudgeResult;
    },
    refetchInterval: (query) =>
      query.state.data?.status === 'pending' ||
      query.state.data?.status === 'judging'
        ? 1500
        : false,
  });

  useEffect(() => {
    if (!accessToken || !submissionId) return;
    const socket: Socket = io(API_ORIGIN || undefined, {
      auth: (send) => send({ token: getAccessToken() }),
    });
    socket.on('submission.updated', (event: { submissionId: string }) => {
      if (event.submissionId === submissionId) {
        void queryClient.invalidateQueries({
          queryKey: ['submissions', submissionId],
        });
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken, queryClient, submissionId]);

  async function submit() {
    if (!accessToken) {
      setError('請先登入再提交程式碼。');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const response = await authFetch(`${API_BASE}/submissions`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          problemCode,
          ...(contestCode ? { contestCode } : {}),
          language: activeLanguage,
          sourceCode,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string | string[];
        } | null;
        throw new Error(
          Array.isArray(body?.message)
            ? body.message.join(' ')
            : (body?.message ?? '提交失敗，請稍後再試。'),
        );
      }
      const queued = (await response.json()) as QueuedResult;
      setSubmissionId(queued.id);
      await queryClient.invalidateQueries({ queryKey: ['submissions'] });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '提交失敗，請稍後再試。',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="code-workbench"
      className={
        embedded
          ? 'min-w-0'
          : 'scroll-mt-24 mt-6 rounded-lg border border-[var(--mars-border)] bg-white p-4 md:p-4'
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2>程式碼</h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 text-sm">
            <span>字級</span>
            <button
              type="button"
              aria-label="縮小程式碼字級"
              disabled={fontSize <= 12}
              onClick={() => setFontSize((size) => size - 1)}
              className="size-8 rounded-md border border-[var(--mars-border)] disabled:opacity-50"
            >
              −
            </button>
            <span className="w-6 text-center">{fontSize}</span>
            <button
              type="button"
              aria-label="放大程式碼字級"
              disabled={fontSize >= 20}
              onClick={() => setFontSize((size) => size + 1)}
              className="size-8 rounded-md border border-[var(--mars-border)] disabled:opacity-50"
            >
              +
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            語言
            <select
              value={activeLanguage}
              onChange={(event) => {
                setLanguage(event.target.value);
                setSaved(false);
              }}
              className="h-9 rounded-md border border-[var(--mars-border)] px-3"
            >
              {availableLanguages.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.displayName} {item.version}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {loading || (accessToken && languages.isPending) ? (
        <p role="status" className="text-sm">
          正在載入提交設定…
        </p>
      ) : !accessToken ? (
        <p className="rounded-lg bg-[var(--mars-surface)] p-4 text-sm">
          登入後即可編輯及提交程式碼。
        </p>
      ) : languages.isError ? (
        <p role="alert" className="text-sm text-[var(--mars-danger)]">
          無法載入可用語言。
        </p>
      ) : !availableLanguages.length ? (
        <p className="rounded-lg bg-[var(--mars-surface)] p-4 text-sm">
          目前沒有已啟用的題目語言。
        </p>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-[var(--mars-border)]">
            <Editor
              height="420px"
              language={
                activeLanguage === 'python'
                  ? 'python'
                  : activeLanguage === 'java'
                    ? 'java'
                    : 'cpp'
              }
              value={sourceCode}
              onChange={(value) => {
                setSourceCode(value ?? '');
                setSaved(false);
              }}
              theme="light"
              options={{
                automaticLayout: true,
                fontSize,
                minimap: { enabled: false },
                lineNumbers: 'on',
                tabSize: 4,
                scrollBeyondLastLine: false,
              }}
            />
          </div>
          <p className="mt-2 text-right text-xs text-[var(--mars-text-secondary)]">
            {saved ? '草稿已儲存' : '儲存草稿中…'}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit()}
              className="h-9 rounded-md bg-[var(--mars-action)] px-4 font-semibold text-[var(--mars-text-primary)] transition hover:brightness-95"
            >
              {submitting ? '提交中…' : '正式提交'}
            </button>
            <Link
              href={
                contestCode
                  ? `/contests/${encodeURIComponent(contestCode)}#submissions`
                  : '/submissions'
              }
              className="flex h-9 items-center rounded-md px-3 text-sm text-[var(--mars-primary)]"
            >
              查看提交紀錄
            </Link>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-[var(--mars-danger)]">
          {error}
        </p>
      )}
      {submissionId && resultQuery.data && (
        <ResultPanel result={resultQuery.data} />
      )}
      {submissionId && resultQuery.isPending && (
        <p role="status" className="mt-4 text-sm">
          等待評測…
        </p>
      )}
      {submissionId && resultQuery.isError && (
        <p role="alert" className="mt-5 text-sm text-[var(--mars-danger)]">
          {resultQuery.error.message}
        </p>
      )}
    </section>
  );
}

function ResultPanel({ result }: { result: JudgeResult }) {
  return (
    <section
      aria-live="polite"
      className="mt-6 rounded-xl border border-[var(--mars-border)] bg-[var(--mars-background)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3>評測結果 #{(result.id ?? result._id ?? '').slice(-8)}</h3>
        <span className="rounded bg-white px-3 py-1 text-sm font-semibold">
          {statusLabels[result.status] ?? result.status}
        </span>
      </div>
      {(result.executionTimeMs !== undefined ||
        result.memoryUsageKiB !== undefined) && (
        <p className="mt-3 text-sm text-[var(--mars-text-secondary)]">
          時間 {result.executionTimeMs ?? '—'} ms · 記憶體{' '}
          {result.memoryUsageKiB ?? '—'} KiB
        </p>
      )}
      {result.testcaseResults?.length ? (
        <ol className="mt-4 space-y-2">
          {result.testcaseResults.map((testcase) => (
            <li
              key={testcase.testcaseNumber}
              className="flex justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm"
            >
              <span>測資 {testcase.testcaseNumber}</span>
              <span>
                {statusLabels[testcase.status] ?? testcase.status}
                {testcase.executionTimeMs !== undefined
                  ? ` · ${testcase.executionTimeMs} ms`
                  : ''}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
