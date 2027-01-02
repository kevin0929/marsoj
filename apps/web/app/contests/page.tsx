'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { API_BASE, authFetch } from '../../components/auth/session-provider';
import { contestStatusLabels } from '../../lib/contest-status';

interface Contest {
  contestCode: string;
  title: string;
  startAt: string;
  endAt: string;
  status: string;
}

export default function ContestsPage() {
  const query = useQuery({
    queryKey: ['contests'],
    queryFn: async () => {
      const response = await authFetch(`${API_BASE}/contests`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('無法載入競賽。');
      return (await response.json()) as { items: Contest[] };
    },
  });
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      <h1 className="mb-5">競賽</h1>
      {query.isPending && <p>正在載入競賽…</p>}
      {query.isError && <p role="alert">無法載入競賽。</p>}
      {query.data &&
        (query.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="bg-[var(--mars-surface)]">
                <tr>
                  <th className="px-4 py-3">競賽</th>
                  <th className="px-4 py-3">開始</th>
                  <th className="px-4 py-3">結束</th>
                  <th className="px-4 py-3">狀態</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((contest) => (
                  <tr
                    key={contest.contestCode}
                    className="border-t border-[var(--mars-border)]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/contests/${contest.contestCode}`}
                        className="font-semibold hover:underline"
                      >
                        {contest.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {new Date(contest.startAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="px-4 py-3">
                      {new Date(contest.endAt).toLocaleString('zh-TW')}
                    </td>
                    <td className="px-4 py-3">
                      {contestStatusLabels[contest.status] ?? contest.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>目前沒有公開競賽。</p>
        ))}
    </main>
  );
}
