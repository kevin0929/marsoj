'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { API_BASE, authFetch, useSession } from '../auth/session-provider';
import { MarkdownContent } from '../markdown-content';

type TextField =
  | 'description'
  | 'inputDescription'
  | 'outputDescription'
  | 'constraints'
  | 'notes';
type Sample = { input: string; output: string; explanation?: string };
type ProblemForm = {
  problemCode: string;
  title: string;
  description: string;
  inputDescription: string;
  outputDescription: string;
  constraints: string;
  notes: string;
  samples: Sample[];
  tags: string[];
  difficulty: string;
  timeLimitMs: number;
  memoryLimitKiB: number;
  allowedLanguages: string[];
  checkerType: string;
};
type ProblemRecord = ProblemForm & {
  _id: string;
  status: string;
  draftContent?: Partial<ProblemForm>;
};
const blank: ProblemForm = {
  problemCode: '',
  title: '',
  description: '',
  inputDescription: '',
  outputDescription: '',
  constraints: '',
  notes: '',
  samples: [{ input: '', output: '' }],
  tags: [],
  difficulty: 'easy',
  timeLimitMs: 1000,
  memoryLimitKiB: 65536,
  allowedLanguages: ['c', 'cpp', 'python', 'java'],
  checkerType: 'token',
};
const fields: { key: TextField; label: string }[] = [
  { key: 'description', label: 'Description' },
  { key: 'inputDescription', label: 'Input' },
  { key: 'outputDescription', label: 'Output' },
  { key: 'constraints', label: 'Constraints（選填）' },
  { key: 'notes', label: 'Notes' },
];

function MarkdownEditor({
  id,
  label,
  value,
  onChange,
  onUpload,
  busy,
}: {
  id: TextField;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onUpload: (file: File | undefined) => void;
  busy: boolean;
}) {
  const [preview, setPreview] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  function insert(before: string, after = before, placeholder = '文字') {
    const element = input.current;
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    onChange(
      `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`,
    );
    setPreview(false);
  }
  return (
    <section className="border-t border-[var(--mars-border)] py-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`field-${id}`} className="text-sm font-semibold">
          {label}
        </label>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => insert('## ', '', '小標題')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 小標題`}
          >
            H2
          </button>
          <button
            type="button"
            onClick={() => insert('**')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 粗體`}
          >
            B
          </button>
          <button
            type="button"
            onClick={() => insert('*')}
            className="rounded px-2 py-1 italic hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 斜體`}
          >
            I
          </button>
          <button
            type="button"
            onClick={() => insert('$', '$', 'x')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 公式`}
          >
            ∑
          </button>
          <button
            type="button"
            onClick={() => insert('[', '](https://example.com)', '連結文字')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 連結`}
          >
            連結
          </button>
          <button
            type="button"
            onClick={() => insert('- ', '', '項目')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 清單`}
          >
            清單
          </button>
          <button
            type="button"
            onClick={() => insert('```\n', '\n```', '程式碼')}
            className="rounded px-2 py-1 hover:bg-[var(--mars-surface)]"
            aria-label={`${label} 程式碼區塊`}
          >
            程式碼
          </button>
          <label className="cursor-pointer rounded px-2 py-1 hover:bg-[var(--mars-surface)]">
            圖片
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              disabled={busy}
              onChange={(event) => {
                onUpload(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => setPreview((current) => !current)}
            className="rounded border border-[var(--mars-border)] px-2 py-1"
          >
            {preview ? '編輯' : '預覽'}
          </button>
        </div>
      </div>
      {preview ? (
        <div className="min-h-28 rounded-md border border-[var(--mars-border)] bg-white px-3 py-2 text-sm">
          <MarkdownContent source={value} />
        </div>
      ) : (
        <textarea
          ref={input}
          id={`field-${id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={id === 'description' ? 8 : 4}
          className="w-full resize-y rounded-md border border-[var(--mars-border)] bg-white px-3 py-2 text-sm leading-6"
        />
      )}
    </section>
  );
}

export function ProblemEditor({ problemId }: { problemId: string | null }) {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [form, setForm] = useState<ProblemForm>(blank);
  const [status, setStatus] = useState('draft');
  const [fetching, setFetching] = useState(Boolean(problemId));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [tagsText, setTagsText] = useState('');
  const update = <K extends keyof ProblemForm>(key: K, value: ProblemForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  async function request(path: string, init: RequestInit = {}) {
    if (!accessToken) throw new Error('請先登入。');
    const response = await authFetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        ...(init.body instanceof FormData
          ? {}
          : { 'content-type': 'application/json' }),
        ...init.headers,
      },
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      throw new Error(
        Array.isArray(body?.message)
          ? body.message.join('；')
          : (body?.message ?? `API 請求失敗（${response.status}）。`),
      );
    }
    return response.json();
  }
  useEffect(() => {
    if (loading) return;
    if (!accessToken || !user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'admin') {
      router.replace('/problems');
      return;
    }
    if (!problemId) return;
    let active = true;
    authFetch(`${API_BASE}/admin/problems/${encodeURIComponent(problemId)}`, {
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('無法載入題目。');
        return response.json() as Promise<ProblemRecord>;
      })
      .then((record) => {
        if (active) {
          const data = { ...record, ...record.draftContent };
          setForm({
            ...blank,
            ...data,
            samples: data.samples?.length ? data.samples : blank.samples,
          });
          setTagsText((data.tags ?? []).join(', '));
          setStatus(record.status);
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : '無法載入題目。');
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, user, loading, problemId, router]);
  async function save(importFile?: File) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      let data: object = {
        ...form,
        tags: tagsText
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      };
      if (importFile) {
        if (importFile.size > 1024 * 1024)
          throw new Error('JSON 檔案不得超過 1 MiB。');
        let parsed: unknown;
        try {
          parsed = JSON.parse(await importFile.text());
        } catch {
          throw new Error('無法讀取 JSON，請確認檔案格式。');
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
          throw new Error('請上傳包含單一題目物件的 JSON 檔案。');
        data = parsed;
      }
      const record = (await request(
        problemId ? `/admin/problems/${problemId}` : '/admin/problems',
        { method: problemId ? 'PATCH' : 'POST', body: JSON.stringify(data) },
      )) as ProblemRecord;
      setMessage('草稿已儲存。');
      if (!problemId) router.replace(`/admin/problems/${record._id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '儲存失敗。');
    } finally {
      setBusy(false);
    }
  }
  async function uploadImage(field: TextField, file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const uploaded = (await request('/admin/assets', {
        method: 'POST',
        body,
      })) as { url: string };
      update(field, `${form[field].trimEnd()}\n\n![圖片](${uploaded.url})\n`);
      setMessage('圖片已加入欄位，請儲存草稿。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '圖片上傳失敗。');
    } finally {
      setBusy(false);
    }
  }
  async function uploadTestcases(file: File | undefined) {
    if (!problemId || !file) return;
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      await request(`/admin/problems/${problemId}/testcases`, {
        method: 'POST',
        body,
      });
      setMessage('測資已上傳。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '測資上傳失敗。');
    } finally {
      setBusy(false);
    }
  }
  async function action(path: string, method: 'POST' | 'PATCH', body?: object) {
    setBusy(true);
    setError('');
    try {
      const result = (await request(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      })) as { status?: string };
      if (result.status) setStatus(result.status);
      setMessage('題目狀態已更新。');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '操作失敗。');
    } finally {
      setBusy(false);
    }
  }
  if (loading || !user || user.role !== 'admin')
    return <main className="px-4 py-8">正在確認管理員身分…</main>;
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 md:px-8">
      <nav className="mb-4 text-sm">
        <Link href="/admin/problems" className="text-[var(--mars-primary)]">
          題目管理
        </Link>
        <span className="mx-2 text-[var(--mars-text-secondary)]">›</span>
        {problemId ? form.problemCode || '編輯題目' : '新增題目'}
      </nav>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>{problemId ? `編輯題目 ${form.problemCode}` : '新增題目'}</h1>
        <div className="flex gap-2">
          <Link
            href="/admin/problems"
            className="inline-flex h-9 items-center rounded-md border border-[var(--mars-border)] px-3 text-sm"
          >
            返回列表
          </Link>
          <button
            type="button"
            disabled={busy || fetching}
            onClick={() => void save()}
            className="h-9 rounded-md bg-[var(--mars-action)] px-4 text-sm font-semibold disabled:opacity-50"
          >
            儲存草稿
          </button>
        </div>
      </header>
      {!problemId && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
          <label className="cursor-pointer rounded-md border border-[var(--mars-border)] px-3 py-2 focus-within:outline focus-within:outline-2">
            匯入 JSON 並建立草稿
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void save(file);
              }}
            />
          </label>
          <a href="/problem-example.json" download className="underline">
            下載 JSON 範例
          </a>
        </div>
      )}
      {fetching ? (
        <p>正在載入題目…</p>
      ) : (
        <div className="rounded-lg border border-[var(--mars-border)] bg-white p-4 md:p-5">
          <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
            <label className="text-sm font-semibold">
              題號
              <input
                value={form.problemCode}
                onChange={(event) => update('problemCode', event.target.value)}
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-3 font-mono text-sm"
              />
            </label>
            <label className="text-sm font-semibold">
              Title
              <input
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-3 text-sm"
              />
            </label>
          </div>
          {fields.map(({ key, label }) => (
            <MarkdownEditor
              key={key}
              id={key}
              label={label}
              value={form[key]}
              onChange={(value) => update(key, value)}
              onUpload={(file) => void uploadImage(key, file)}
              busy={busy}
            />
          ))}
          <section className="border-t border-[var(--mars-border)] py-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base">範例測資</h2>
              <button
                type="button"
                onClick={() =>
                  update('samples', [
                    ...form.samples,
                    { input: '', output: '' },
                  ])
                }
                className="h-8 rounded-md border border-[var(--mars-border)] px-3 text-xs"
              >
                新增範例
              </button>
            </div>
            {form.samples.map((sample, index) => (
              <div
                key={index}
                className="mb-3 grid gap-3 rounded-md bg-[var(--mars-surface)] p-3 md:grid-cols-2"
              >
                <label className="text-xs font-semibold">
                  輸入 {index + 1}
                  <textarea
                    value={sample.input}
                    onChange={(event) =>
                      update(
                        'samples',
                        form.samples.map((item, i) =>
                          i === index
                            ? { ...item, input: event.target.value }
                            : item,
                        ),
                      )
                    }
                    rows={3}
                    className="mt-1 w-full rounded-md border border-[var(--mars-border)] bg-white p-2 font-mono text-sm"
                  />
                </label>
                <label className="text-xs font-semibold">
                  輸出 {index + 1}
                  <textarea
                    value={sample.output}
                    onChange={(event) =>
                      update(
                        'samples',
                        form.samples.map((item, i) =>
                          i === index
                            ? { ...item, output: event.target.value }
                            : item,
                        ),
                      )
                    }
                    rows={3}
                    className="mt-1 w-full rounded-md border border-[var(--mars-border)] bg-white p-2 font-mono text-sm"
                  />
                </label>
                <label className="text-xs font-semibold md:col-span-2">
                  範例說明（Markdown）
                  <textarea
                    value={sample.explanation ?? ''}
                    onChange={(event) =>
                      update(
                        'samples',
                        form.samples.map((item, i) =>
                          i === index
                            ? { ...item, explanation: event.target.value }
                            : item,
                        ),
                      )
                    }
                    rows={2}
                    className="mt-1 w-full rounded-md border border-[var(--mars-border)] bg-white p-2 text-sm"
                  />
                </label>
                {form.samples.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        'samples',
                        form.samples.filter((_, i) => i !== index),
                      )
                    }
                    className="justify-self-start text-xs text-[var(--mars-danger)]"
                  >
                    移除範例 {index + 1}
                  </button>
                )}
              </div>
            ))}
          </section>
          <section className="grid gap-3 border-t border-[var(--mars-border)] py-4 md:grid-cols-3">
            <label className="text-sm">
              難度
              <select
                value={form.difficulty}
                onChange={(event) => update('difficulty', event.target.value)}
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-2"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <label className="text-sm">
              時間限制 (ms)
              <input
                type="number"
                min={1}
                value={form.timeLimitMs}
                onChange={(event) =>
                  update('timeLimitMs', Number(event.target.value))
                }
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
              />
            </label>
            <label className="text-sm">
              記憶體限制 (KiB)
              <input
                type="number"
                min={1}
                value={form.memoryLimitKiB}
                onChange={(event) =>
                  update('memoryLimitKiB', Number(event.target.value))
                }
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
              />
            </label>
            <label className="text-sm md:col-span-3">
              標籤（逗號分隔）
              <input
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
              />
            </label>
            <label className="text-sm">
              答案比對
              <select
                value={form.checkerType}
                onChange={(event) => update('checkerType', event.target.value)}
                className="mt-1 block h-9 w-full rounded-md border border-[var(--mars-border)] px-2"
              >
                <option value="token">Token Match</option>
                <option value="exact">Exact Match</option>
              </select>
            </label>
            <fieldset className="text-sm md:col-span-2">
              <legend>允許語言</legend>
              <div className="mt-2 flex flex-wrap gap-4">
                {(['c', 'cpp', 'python', 'java'] as const).map((language) => (
                  <label key={language} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.allowedLanguages.includes(language)}
                      onChange={(event) =>
                        update(
                          'allowedLanguages',
                          event.target.checked
                            ? [...form.allowedLanguages, language]
                            : form.allowedLanguages.filter(
                                (item) => item !== language,
                              ),
                        )
                      }
                    />
                    {language}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
          {problemId && (
            <div className="flex flex-wrap gap-2 border-t border-[var(--mars-border)] pt-4 text-sm">
              <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-[var(--mars-border)] px-3">
                上傳測資 ZIP
                <input
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(event) => {
                    void uploadTestcases(event.currentTarget.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void action(`/admin/problems/${problemId}/publish`, 'POST')
                }
                className="h-9 rounded-md bg-[var(--mars-action)] px-3 font-semibold"
              >
                發布新版本
              </button>
              {status === 'published' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      `/admin/problems/${problemId}/status`,
                      'PATCH',
                      { status: 'hidden' },
                    )
                  }
                  className="h-9 rounded-md border border-[var(--mars-border)] px-3"
                >
                  隱藏題目
                </button>
              )}
              {status !== 'archived' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      `/admin/problems/${problemId}/status`,
                      'PATCH',
                      { status: 'archived' },
                    )
                  }
                  className="h-9 rounded-md border border-[var(--mars-border)] px-3"
                >
                  封存題目
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-[var(--mars-success)]">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--mars-danger)]">
          {error}
        </p>
      )}
    </main>
  );
}
