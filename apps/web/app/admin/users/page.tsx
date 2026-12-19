'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  API_BASE,
  useSession,
} from '../../../components/auth/session-provider';

interface Account {
  _id: string;
  username: string;
  displayName: string;
  group?: string;
  role: string;
  status: string;
}
interface ImportPreview {
  total: number;
  items: Array<{ username: string; displayName: string; group: string }>;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const client = useQueryClient();
  const { accessToken, user, loading } = useSession();
  const [message, setMessage] = useState('');
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!loading && user?.role !== 'admin') router.replace('/');
  }, [loading, user, router]);
  const accounts = useQuery({
    queryKey: ['admin-users', accessToken, page],
    enabled: Boolean(accessToken && user?.role === 'admin'),
    queryFn: async () => {
      const response = await fetch(
        `${API_BASE}/admin/users?page=${page}&pageSize=20`,
        {
          headers: { authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入帳號。');
      return (await response.json()) as { items: Account[]; total: number };
    },
  });
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    const response = await fetch(`${API_BASE}/admin/users`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    setMessage(
      response.ok
        ? '帳號已建立。'
        : response.status === 409
          ? '帳號已存在。'
          : '無法建立帳號。',
    );
    if (response.ok) {
      form.reset();
      void client.invalidateQueries({ queryKey: ['admin-users'] });
    }
  }
  async function setStatus(account: Account) {
    if (
      account.status === 'active' &&
      !window.confirm(`停用 ${account.username}？`)
    )
      return;
    const status = account.status === 'active' ? 'disabled' : 'active';
    const response = await fetch(
      `${API_BASE}/admin/users/${account._id}/status`,
      {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status }),
      },
    );
    setMessage(response.ok ? '帳號狀態已更新。' : '無法更新帳號。');
    if (response.ok)
      void client.invalidateQueries({ queryKey: ['admin-users'] });
  }
  async function previewCsv() {
    setPreview(null);
    const response = await fetch(`${API_BASE}/admin/users/import/preview`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ csv: csvText }),
    });
    if (!response.ok) {
      setMessage('CSV 驗證失敗，請檢查欄位與重複帳號。');
      return;
    }
    setPreview((await response.json()) as ImportPreview);
    setMessage('');
  }
  async function importCsv() {
    if (!preview || !window.confirm(`匯入 ${preview.total} 筆帳號？`)) return;
    const response = await fetch(`${API_BASE}/admin/users/import`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ csv: csvText }),
    });
    setMessage(
      response.ok
        ? `已匯入 ${preview.total} 筆帳號。`
        : '匯入失敗，請重新預覽並檢查帳號列表。',
    );
    if (response.ok) {
      setCsvText('');
      setPreview(null);
      void client.invalidateQueries({ queryKey: ['admin-users'] });
    }
  }
  if (loading || user?.role !== 'admin')
    return (
      <main className="mx-auto max-w-6xl px-4 py-6">正在確認管理員身分…</main>
    );
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <h1 className="mb-5">帳號管理</h1>
      <form
        onSubmit={(event) => void create(event)}
        className="mb-6 grid gap-2 rounded-lg border border-[var(--mars-border)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          required
          name="username"
          placeholder="帳號"
          aria-label="新帳號"
          className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
        />
        <input
          required
          name="displayName"
          placeholder="顯示名稱"
          aria-label="顯示名稱"
          className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
        />
        <input
          required
          minLength={16}
          type="password"
          name="password"
          placeholder="初始密碼（至少 16 字）"
          aria-label="初始密碼"
          autoComplete="new-password"
          className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
        />
        <input
          name="group"
          placeholder="群組"
          aria-label="群組"
          className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm"
        />
        <button
          type="submit"
          className="h-9 rounded-md bg-[var(--mars-primary)] px-3 text-sm font-semibold text-white"
        >
          建立帳號
        </button>
      </form>
      <section className="mb-6 rounded-lg border border-[var(--mars-border)] bg-white p-4">
        <h2 className="mb-3 text-lg">CSV 匯入</h2>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="選擇帳號 CSV"
          onChange={(event) => {
            setPreview(null);
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 1_048_576) {
              setMessage('CSV 超過 1 MiB。');
              return;
            }
            void file.text().then(setCsvText);
          }}
          className="block w-full text-sm"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!csvText}
            onClick={() => void previewCsv()}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 text-sm disabled:opacity-50"
          >
            預覽匯入
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={() => void importCsv()}
            className="h-9 rounded-md bg-[var(--mars-primary)] px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            確認匯入
          </button>
        </div>
        {preview && (
          <div className="mt-3 text-sm">
            <p>預計匯入 {preview.total} 筆帳號</p>
            <ul className="mt-2 max-h-40 overflow-y-auto">
              {preview.items.map((item) => (
                <li key={item.username}>
                  {item.username} · {item.displayName} · {item.group}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      {message && (
        <p role="status" className="mb-4 text-sm">
          {message}
        </p>
      )}
      {accounts.isPending && <p>正在載入帳號…</p>}
      {accounts.isError && <p role="alert">無法載入帳號。</p>}
      {accounts.data && (
        <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
          <table className="w-full min-w-[35rem] text-left text-sm">
            <thead className="bg-[var(--mars-surface)]">
              <tr>
                <th className="px-4 py-3">帳號</th>
                <th className="px-4 py-3">名稱</th>
                <th className="px-4 py-3">群組</th>
                <th className="px-4 py-3">狀態</th>
                <th className="px-4 py-3">操作</th>
              </tr>
            </thead>
            <tbody>
              {accounts.data.items.map((account) => (
                <tr
                  key={account._id}
                  className="border-t border-[var(--mars-border)]"
                >
                  <td className="px-4 py-3">{account.username}</td>
                  <td className="px-4 py-3">{account.displayName}</td>
                  <td className="px-4 py-3">{account.group ?? '—'}</td>
                  <td className="px-4 py-3">
                    {account.status === 'active' ? '啟用' : '停用'}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void setStatus(account)}
                      className="rounded-md border border-[var(--mars-border)] px-3 py-1"
                    >
                      {account.status === 'active' ? '停用' : '啟用'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {accounts.data && accounts.data.total > 20 && (
        <nav
          aria-label="帳號分頁"
          className="mt-4 flex items-center justify-end gap-3 text-sm"
        >
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            上一頁
          </button>
          <span>第 {page} 頁</span>
          <button
            type="button"
            disabled={page * 20 >= accounts.data.total}
            onClick={() => setPage((value) => value + 1)}
            className="h-9 rounded-md border border-[var(--mars-border)] px-3 disabled:opacity-50"
          >
            下一頁
          </button>
        </nav>
      )}
    </main>
  );
}
