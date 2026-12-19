'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  API_BASE,
  useSession,
} from '../../../components/auth/session-provider';

interface Contest {
  contestCode: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  status: string;
}
interface Standing {
  rank: number;
  userId: string;
  solved: number;
  penaltyMinutes: number;
  problems: Array<{
    problemVersionId: string;
    wrongAttempts: number;
    acceptedAtMinute: number | null;
  }>;
}
interface ContestProblem {
  label: string;
  problemCode: string;
  title: string;
}

export default function ContestPage() {
  const { id } = useParams<{ id: string }>();
  const { accessToken } = useSession();
  const client = useQueryClient();
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const [joinMessage, setJoinMessage] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const contest = useQuery({
    queryKey: ['contest', id],
    refetchInterval: 15000,
    queryFn: async () => {
      const response = await fetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('找不到競賽。');
      return (await response.json()) as Contest;
    },
  });
  const standings = useQuery({
    queryKey: ['contest-standings', id],
    enabled: contest.data?.status !== 'upcoming' && Boolean(contest.data),
    refetchInterval: 15000,
    queryFn: async () => {
      const response = await fetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/standings`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('無法載入排行榜。');
      return (await response.json()) as { items: Standing[] };
    },
  });
  const problems = useQuery({
    queryKey: ['contest-problems', id, accessToken],
    enabled: Boolean(
      accessToken && contest.data && contest.data.status !== 'upcoming',
    ),
    queryFn: async () => {
      const response = await fetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/problems`,
        {
          headers: { authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        },
      );
      if (response.status === 404) return [] as ContestProblem[];
      if (!response.ok) throw new Error('無法載入競賽題目。');
      return (await response.json()) as ContestProblem[];
    },
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!accessToken) return;
    const socket = io(API_BASE.replace(/\/api\/v1\/?$/, ''), {
      auth: { token: accessToken },
    });
    socketRef.current = socket;
    socket.on('connect', () =>
      socket.emit('contest.subscribe', { contestCode: id }),
    );
    socket.on(
      'contest.standings.updated',
      () =>
        void client.invalidateQueries({ queryKey: ['contest-standings', id] }),
    );
    return () => {
      socketRef.current = null;
      socket.disconnect();
    };
  }, [accessToken, client, id]);
  async function join() {
    const response = await fetch(
      `${API_BASE}/contests/${encodeURIComponent(id)}/join`,
      { method: 'POST', headers: { authorization: `Bearer ${accessToken}` } },
    );
    setJoinMessage(response.ok ? '已加入競賽。' : '無法加入競賽。');
    if (response.ok)
      socketRef.current?.emit('contest.subscribe', { contestCode: id });
    if (response.ok)
      void client.invalidateQueries({ queryKey: ['contest-problems', id] });
  }
  const remaining = contest.data
    ? Math.max(
        0,
        new Date(
          contest.data.status === 'upcoming'
            ? contest.data.startAt
            : contest.data.endAt,
        ).getTime() - now,
      )
    : 0;
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      {contest.isPending && <p>正在載入競賽…</p>}
      {contest.isError && <p role="alert">找不到競賽。</p>}
      {contest.data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1>{contest.data.title}</h1>
              <p className="mt-2 text-sm text-[var(--mars-text-secondary)]">
                {contest.data.status} ·{' '}
                {contest.data.status === 'upcoming' ? '距離開始' : '距離結束'}{' '}
                {Math.floor(remaining / 60000)} 分{' '}
                {Math.floor(remaining / 1000) % 60} 秒
              </p>
            </div>
            {accessToken && contest.data.status !== 'ended' && (
              <button
                type="button"
                onClick={() => void join()}
                className="h-9 rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white"
              >
                加入競賽
              </button>
            )}
          </div>
          {joinMessage && (
            <p role="status" className="mt-3 text-sm">
              {joinMessage}
            </p>
          )}
          <p className="mt-6 whitespace-pre-wrap text-sm">
            {contest.data.description}
          </p>
          {problems.data && problems.data.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-xl">競賽題目</h2>
              <div className="rounded-lg border border-[var(--mars-border)] bg-white">
                {problems.data.map((problem) => (
                  <Link
                    key={problem.label}
                    href={`/contests/${encodeURIComponent(id)}/problems/${problem.label}`}
                    className="block border-b border-[var(--mars-border)] px-4 py-3 text-sm hover:bg-[var(--mars-surface)]"
                  >
                    {problem.label} · {problem.title}
                  </Link>
                ))}
              </div>
            </section>
          )}
          <h2 className="mb-3 mt-8 text-xl">排行榜</h2>
          {contest.data.status === 'upcoming' ? (
            <p>競賽開始後顯示排行榜。</p>
          ) : standings.isError ? (
            <p role="alert">無法載入排行榜。</p>
          ) : standings.data?.items.length ? (
            <div className="overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-[var(--mars-surface)]">
                  <tr>
                    <th className="px-4 py-3">排名</th>
                    <th className="px-4 py-3">參賽者</th>
                    <th className="px-4 py-3">解題數</th>
                    <th className="px-4 py-3">罰時</th>
                    <th className="px-4 py-3">各題</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.data.items.map((item) => (
                    <tr
                      key={item.userId}
                      className="border-t border-[var(--mars-border)]"
                    >
                      <td className="px-4 py-3">{item.rank}</td>
                      <td className="px-4 py-3">{item.userId}</td>
                      <td className="px-4 py-3">{item.solved}</td>
                      <td className="px-4 py-3">{item.penaltyMinutes} 分</td>
                      <td className="px-4 py-3">
                        {item.problems.map((problem, index) => (
                          <span key={problem.problemVersionId} className="mr-3">
                            {String.fromCharCode(65 + index)}{' '}
                            {problem.acceptedAtMinute === null
                              ? `未解出 (${problem.wrongAttempts})`
                              : `${problem.acceptedAtMinute} 分 (${problem.wrongAttempts})`}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>目前沒有排名資料。</p>
          )}
        </>
      )}
    </main>
  );
}
