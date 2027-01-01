'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { API_BASE, authFetch, useSession } from '../auth/session-provider';
import { contestStatusLabels } from '../../lib/contest-status';

interface ContestRecord {
  contestCode: string;
  title: string;
  description: string;
  rules: string;
  startAt: string;
  endAt: string;
  penaltyMinutes: number;
  allowedLanguages: string[];
  status: string;
  participantCount: number;
  problems: Array<{ problemCode: string | null; title: string | null }>;
}

interface ProblemOption {
  problemCode: string;
  title: string;
  status: string;
}

const languages = [
  ['c', 'C'],
  ['cpp', 'C++'],
  ['python', 'Python'],
  ['java', 'Java'],
] as const;

const blank = {
  contestCode: '',
  title: '',
  description: '',
  rules: '',
  startAt: '',
  endAt: '',
  penaltyMinutes: '20',
  allowedLanguages: [] as string[],
  problemCodes: [] as string[],
};

const inputClass =
  'mt-1 w-full rounded-md border border-[var(--mars-border)] bg-white px-3 py-2 text-sm disabled:bg-[var(--mars-surface)]';
const secondaryButton =
  'h-9 rounded-md border border-[var(--mars-border)] px-4 text-sm font-semibold disabled:opacity-50';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authFetch(`${API_BASE}${path}`, {
    ...init,
    cache: 'no-store',
    headers: init.body ? { 'content-type': 'application/json' } : {},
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
  return (await response.json()) as T;
}

// datetime-local inputs use the browser's time zone and have no offset.
function toLocalInput(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function ContestEditor({ contestCode }: { contestCode: string | null }) {
  const router = useRouter();
  const { user, loading } = useSession();
  const isAdmin = user?.role === 'admin';
  const [form, setForm] = useState(blank);
  const [record, setRecord] = useState<ContestRecord | null>(null);
  const [options, setOptions] = useState<ProblemOption[]>([]);
  const [problemInput, setProblemInput] = useState('');
  const [fetching, setFetching] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const status = record?.status ?? 'draft';
  const beforeStart = status === 'draft' || status === 'upcoming';
  const editable = beforeStart || status === 'running';
  const path = `/admin/contests/${encodeURIComponent(contestCode ?? '')}`;
  const update = <K extends keyof typeof blank>(
    key: K,
    value: (typeof blank)[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  function show(contest: ContestRecord) {
    setRecord(contest);
    setForm({
      contestCode: contest.contestCode,
      title: contest.title,
      description: contest.description,
      rules: contest.rules,
      startAt: toLocalInput(contest.startAt),
      endAt: toLocalInput(contest.endAt),
      penaltyMinutes: String(contest.penaltyMinutes),
      allowedLanguages: contest.allowedLanguages,
      problemCodes: contest.problems.flatMap((item) => item.problemCode ?? []),
    });
  }

  useEffect(() => {
    if (loading) return;
    if (!isAdmin) {
      router.replace(user ? '/contests' : '/login');
      return;
    }
    let active = true;
    Promise.all([
      request<ProblemOption[]>('/admin/problems'),
      contestCode
        ? request<ContestRecord>(
            `/admin/contests/${encodeURIComponent(contestCode)}`,
          )
        : null,
    ])
      .then(([problems, contest]) => {
        if (!active) return;
        setOptions(
          problems.filter(
            (item) => item.status === 'published' || item.status === 'hidden',
          ),
        );
        if (contest) show(contest);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [loading, isAdmin, user, contestCode, router]);

  function addProblem() {
    const code = problemInput.trim().toUpperCase();
    if (!code) return;
    setError('');
    if (!options.some((item) => item.problemCode === code)) {
      setError(`找不到已發布的題目 ${code}。`);
      return;
    }
    if (form.problemCodes.includes(code)) {
      setError(`${code} 已在競賽中。`);
      return;
    }
    if (form.problemCodes.length >= 26) {
      setError('競賽最多 26 題。');
      return;
    }
    update('problemCodes', [...form.problemCodes, code]);
    setProblemInput('');
  }

  function moveProblem(index: number, offset: number) {
    const next = [...form.problemCodes];
    const [code] = next.splice(index, 1);
    next.splice(index + offset, 0, code!);
    update('problemCodes', next);
  }

  async function perform(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setMessage(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '操作失敗。');
    } finally {
      setBusy(false);
    }
  }

  async function saveForm() {
    const body = {
      title: form.title.trim(),
      description: form.description,
      rules: form.rules,
      endAt: new Date(form.endAt).toISOString(),
      ...(beforeStart
        ? {
            startAt: new Date(form.startAt).toISOString(),
            penaltyMinutes: Number(form.penaltyMinutes),
            allowedLanguages: form.allowedLanguages,
            problemCodes: form.problemCodes,
          }
        : {}),
    };
    if (contestCode) {
      await request(path, { method: 'PATCH', body: JSON.stringify(body) });
      return;
    }
    const created = await request<{ contestCode: string }>('/admin/contests', {
      method: 'POST',
      body: JSON.stringify({ ...body, contestCode: form.contestCode.trim() }),
    });
    router.replace(
      `/admin/contests/${encodeURIComponent(created.contestCode)}`,
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const publish =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
      'publish';
    if (
      publish &&
      new Date(form.startAt) <= new Date() &&
      !window.confirm('開始時間已過，發布後會立即開賽。確定發布？')
    )
      return;
    void perform(async () => {
      await saveForm();
      if (publish) await request(`${path}/publish`, { method: 'POST' });
      if (contestCode) show(await request<ContestRecord>(path));
      return publish ? '競賽已發布。' : '競賽已儲存。';
    });
  }

  function cancel() {
    if (!window.confirm(`取消競賽「${record?.title}」？取消後無法復原。`))
      return;
    void perform(async () => {
      await request(`${path}/cancel`, { method: 'POST' });
      show(await request<ContestRecord>(path));
      return '競賽已取消。';
    });
  }

  if (loading || !isAdmin)
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">正在確認管理員身分…</main>
    );
  if (fetching)
    return <main className="mx-auto max-w-6xl px-4 py-8">正在載入競賽…</main>;
  if (contestCode && !record)
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <p role="alert">{error || '找不到競賽。'}</p>
        <Link href="/admin/contests" className="text-[var(--mars-primary)]">
          返回列表
        </Link>
      </main>
    );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{contestCode ? '編輯競賽' : '新增競賽'}</h1>
          {record && (
            <p className="mt-1 text-sm text-[var(--mars-text-secondary)]">
              {contestStatusLabels[status] ?? status} ·{' '}
              {record.participantCount} 位參賽者
            </p>
          )}
        </div>
        <div className="flex items-center gap-4 text-sm text-[var(--mars-primary)]">
          {record && status !== 'draft' && status !== 'cancelled' && (
            <Link href={`/contests/${encodeURIComponent(record.contestCode)}`}>
              查看競賽頁
            </Link>
          )}
          <Link href="/admin/contests">返回列表</Link>
        </div>
      </header>
      <form
        onSubmit={submit}
        className="grid gap-4 rounded-lg border border-[var(--mars-border)] bg-white p-4 text-sm md:grid-cols-2"
      >
        <label className="font-semibold">
          競賽編號
          <input
            required
            disabled={Boolean(contestCode)}
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,31}"
            title="英數字、底線或連字號，最多 32 字"
            value={form.contestCode}
            onChange={(event) =>
              update('contestCode', event.target.value.toUpperCase())
            }
            className={inputClass}
          />
        </label>
        <label className="font-semibold">
          名稱
          <input
            required
            maxLength={160}
            disabled={!editable}
            value={form.title}
            onChange={(event) => update('title', event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="font-semibold">
          開始時間
          <input
            required
            type="datetime-local"
            disabled={!beforeStart}
            value={form.startAt}
            onChange={(event) => update('startAt', event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="font-semibold">
          結束時間
          <input
            required
            type="datetime-local"
            disabled={!editable}
            value={form.endAt}
            onChange={(event) => update('endAt', event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="font-semibold">
          錯誤罰時（分鐘）
          <input
            required
            type="number"
            min={0}
            max={120}
            disabled={!beforeStart}
            value={form.penaltyMinutes}
            onChange={(event) => update('penaltyMinutes', event.target.value)}
            className={inputClass}
          />
        </label>
        <fieldset disabled={!beforeStart}>
          <legend className="font-semibold">允許語言（未選即不限）</legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {languages.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.allowedLanguages.includes(key)}
                  onChange={(event) =>
                    update(
                      'allowedLanguages',
                      event.target.checked
                        ? [...form.allowedLanguages, key]
                        : form.allowedLanguages.filter((item) => item !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="font-semibold md:col-span-2">
          說明
          <textarea
            rows={4}
            maxLength={50_000}
            disabled={!editable}
            value={form.description}
            onChange={(event) => update('description', event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="font-semibold md:col-span-2">
          規則
          <textarea
            rows={4}
            maxLength={50_000}
            disabled={!editable}
            value={form.rules}
            onChange={(event) => update('rules', event.target.value)}
            className={inputClass}
          />
        </label>
        <section className="md:col-span-2" aria-labelledby="contest-problems">
          <h2 id="contest-problems" className="text-base">
            題目
          </h2>
          {beforeStart && (
            <div className="mt-2 flex max-w-md gap-2">
              <input
                aria-label="題號"
                placeholder="題號"
                list="contest-problem-options"
                value={problemInput}
                onChange={(event) => setProblemInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  addProblem();
                }}
                className="h-9 min-w-0 flex-1 rounded-md border border-[var(--mars-border)] px-3"
              />
              <datalist id="contest-problem-options">
                {options.map((item) => (
                  <option key={item.problemCode} value={item.problemCode}>
                    {item.title}
                  </option>
                ))}
              </datalist>
              <button
                type="button"
                onClick={addProblem}
                className={secondaryButton}
              >
                加入題目
              </button>
            </div>
          )}
          {form.problemCodes.length ? (
            <ol className="mt-3 divide-y divide-[var(--mars-border)] rounded-md border border-[var(--mars-border)]">
              {form.problemCodes.map((code, index) => (
                <li
                  key={code}
                  className="flex flex-wrap items-center gap-3 px-3 py-2"
                >
                  <strong>{String.fromCharCode(65 + index)}</strong>
                  <span className="min-w-0 flex-1">
                    {code}-
                    {options.find((item) => item.problemCode === code)?.title ??
                      record?.problems.find((item) => item.problemCode === code)
                        ?.title}
                  </span>
                  {beforeStart && (
                    <span className="flex gap-3 text-[var(--mars-primary)]">
                      <button
                        type="button"
                        aria-label={`上移 ${code}`}
                        disabled={index === 0}
                        onClick={() => moveProblem(index, -1)}
                        className="disabled:opacity-40"
                      >
                        上移
                      </button>
                      <button
                        type="button"
                        aria-label={`下移 ${code}`}
                        disabled={index === form.problemCodes.length - 1}
                        onClick={() => moveProblem(index, 1)}
                        className="disabled:opacity-40"
                      >
                        下移
                      </button>
                      <button
                        type="button"
                        aria-label={`移除 ${code}`}
                        onClick={() =>
                          update(
                            'problemCodes',
                            form.problemCodes.filter((item) => item !== code),
                          )
                        }
                      >
                        移除
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3">尚未加入題目。</p>
          )}
        </section>
        {error && (
          <p role="alert" className="text-[var(--mars-danger)] md:col-span-2">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="md:col-span-2">
            {message}
          </p>
        )}
        {editable && (
          <div className="flex flex-wrap gap-3 md:col-span-2">
            <button
              type="submit"
              value="save"
              disabled={busy}
              className="h-9 rounded-md bg-[var(--mars-primary)] px-4 font-semibold text-white disabled:opacity-50"
            >
              {contestCode ? '儲存競賽' : '建立競賽'}
            </button>
            {record && status === 'draft' && (
              <button
                type="submit"
                value="publish"
                disabled={busy || !form.problemCodes.length}
                className="h-9 rounded-md bg-[var(--mars-action)] px-4 font-semibold disabled:opacity-50"
              >
                發布競賽
              </button>
            )}
            {record && (
              <button
                type="button"
                disabled={busy}
                onClick={cancel}
                className={`${secondaryButton} text-[var(--mars-danger)]`}
              >
                取消競賽
              </button>
            )}
          </div>
        )}
      </form>
    </main>
  );
}
