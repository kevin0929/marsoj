'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  API_BASE,
  useSession,
} from '../../../components/auth/session-provider';

interface LanguageConfig {
  key: string;
  displayName: string;
  judge0Id?: number;
  version: string;
  sourceExtension: string;
  enabled: boolean;
}

export default function AdminLanguagesPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [languages, setLanguages] = useState<LanguageConfig[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const request = useCallback(
    async (path: string, init?: RequestInit) => {
      if (!accessToken) throw new Error('請先登入。');
      const response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(init?.body ? { 'content-type': 'application/json' } : {}),
          ...init?.headers,
        },
        cache: 'no-store',
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          body?.message ?? `API 請求失敗（${response.status}）。`,
        );
      }
      return response.json();
    },
    [accessToken],
  );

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
    void request('/admin/languages')
      .then((items: LanguageConfig[]) => setLanguages(items))
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : '無法載入語言設定。'),
      );
  }, [loading, accessToken, user, router, request]);

  async function save(language: LanguageConfig) {
    setBusyKey(language.key);
    setError('');
    setMessage('');
    try {
      const updated = (await request(`/admin/languages/${language.key}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: language.displayName,
          judge0Id: language.judge0Id,
          version: language.version,
          enabled: language.enabled,
        }),
      })) as LanguageConfig;
      setLanguages((items) =>
        items.map((item) => (item.key === updated.key ? updated : item)),
      );
      setMessage(`${language.displayName} 設定已儲存。`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '無法儲存語言設定。');
    } finally {
      setBusyKey('');
    }
  }

  if (loading || !user || user.role !== 'admin')
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">正在確認管理員身分…</main>
    );
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 md:px-8">
      <h1>語言設定</h1>
      <p className="mt-3 text-sm text-[var(--mars-text-secondary)]">
        Judge0 language ID 必須依部署 VM
        的實際語言清單設定；未設定或停用的語言不會出現在提交選單。
      </p>
      {error && (
        <p role="alert" className="mt-5 text-sm text-[var(--mars-danger)]">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-5 text-sm text-[var(--mars-success)]">
          {message}
        </p>
      )}
      <div className="mt-4 space-y-3">
        {languages.map((language) => (
          <LanguageRow
            key={language.key}
            language={language}
            disabled={busyKey === language.key}
            onChange={(next) =>
              setLanguages((items) =>
                items.map((item) => (item.key === next.key ? next : item)),
              )
            }
            onSave={() => void save(language)}
          />
        ))}
      </div>
    </main>
  );
}

function LanguageRow({
  language,
  disabled,
  onChange,
  onSave,
}: {
  language: LanguageConfig;
  disabled: boolean;
  onChange: (language: LanguageConfig) => void;
  onSave: () => void;
}) {
  return (
    <section className="grid gap-3 rounded-md border border-[var(--mars-border)] bg-white p-4 md:grid-cols-[1fr_8rem_1fr_auto] md:items-end">
      <label className="text-sm">
        {language.displayName} · {language.key}
        <span className="mt-1 block">
          <input
            value={language.displayName}
            onChange={(event) =>
              onChange({ ...language, displayName: event.target.value })
            }
            maxLength={80}
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
          />
        </span>
      </label>
      <label className="text-sm">
        Judge0 ID
        <span className="mt-1 block">
          <input
            type="number"
            min={1}
            max={10000}
            value={language.judge0Id ?? ''}
            onChange={(event) =>
              onChange({
                ...language,
                judge0Id: event.target.value
                  ? Number(event.target.value)
                  : undefined,
              })
            }
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
          />
        </span>
      </label>
      <label className="text-sm">
        版本
        <span className="mt-1 block">
          <input
            value={language.version}
            onChange={(event) =>
              onChange({ ...language, version: event.target.value })
            }
            maxLength={80}
            className="h-9 w-full rounded-md border border-[var(--mars-border)] px-3"
          />
        </span>
      </label>
      <div className="flex items-center gap-3">
        <label className="flex h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={language.enabled}
            onChange={(event) =>
              onChange({ ...language, enabled: event.target.checked })
            }
          />
          啟用
        </label>
        <button
          disabled={disabled}
          onClick={onSave}
          className="h-9 rounded-md bg-[var(--mars-action)] px-3 text-sm font-semibold text-[var(--mars-text-primary)] transition hover:brightness-95 disabled:opacity-50"
        >
          儲存
        </button>
      </div>
    </section>
  );
}
