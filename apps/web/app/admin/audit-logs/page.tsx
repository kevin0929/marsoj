'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  API_BASE,
  useSession,
} from '../../../components/auth/session-provider';

interface Log {
  _id: string;
  actorId: string;
  action: string;
  target: string;
  createdAt: string;
}

export default function AuditLogsPage() {
  const router = useRouter();
  const { accessToken, user, loading } = useSession();
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!loading && user?.role !== 'admin') router.replace('/');
  }, [loading, user, router]);
  const query = useQuery({
    queryKey: ['audit-logs', accessToken, page],
    enabled: Boolean(accessToken && user?.role === 'admin'),
    queryFn: async () => {
      const response = await fetch(
        `${API_BASE}/admin/audit-logs?page=${page}&pageSize=20`,
        {
          headers: { authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('無法載入稽核紀錄。');
      return (await response.json()) as {
        items: Log[];
        total: number;
        pageSize: number;
      };
    },
  });
  if (loading || user?.role !== 'admin')
    return (
      <main className="mx-auto max-w-6xl px-4 py-6">正在確認管理員身分…</main>
    );
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <h1 className="mb-5">稽核紀錄</h1>
      {query.isPending && <p>正在載入紀錄…</p>}
      {query.isError && <p role="alert">無法載入稽核紀錄。</p>}
      {query.data &&
        (query.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-[var(--mars-surface)]">
                <tr>
                  <th className="px-4 py-2.5">時間</th>
                  <th className="px-4 py-2.5">管理員</th>
                  <th className="px-4 py-2.5">動作</th>
                  <th className="px-4 py-2.5">目標</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((log) => (
                  <tr
                    key={log._id}
                    className="border-t border-[var(--mars-border)]"
                  >
                    <td className="px-4 py-2.5">
                      {new Date(log.createdAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{log.actorId}</td>
                    <td className="px-4 py-2.5">{log.action}</td>
                    <td className="px-4 py-2.5">{log.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>目前沒有稽核紀錄。</p>
        ))}
      {query.data && query.data.total > query.data.pageSize && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="disabled:opacity-50"
          >
            上一頁
          </button>
          <span>第 {page} 頁</span>
          <button
            type="button"
            disabled={page * query.data.pageSize >= query.data.total}
            onClick={() => setPage(page + 1)}
            className="disabled:opacity-50"
          >
            下一頁
          </button>
        </div>
      )}
    </main>
  );
}
