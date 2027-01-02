'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  API_BASE,
  API_ORIGIN,
  authFetch,
  getAccessToken,
  useSession,
} from '../../../components/auth/session-provider';
import {
  Scoreboard,
  type Standing,
} from '../../../components/contests/scoreboard';
import { ContestSubmissions } from '../../../components/contests/contest-submissions';
import { ContestTimeline } from '../../../components/contests/contest-timeline';

interface Contest {
  contestCode: string;
  title: string;
  description: string;
  rules?: string;
  startAt: string;
  endAt: string;
  status: string;
}
interface ContestProblem {
  label: string;
  problemCode: string;
  title: string;
}

export default function ContestPage() {
  const { id } = useParams<{ id: string }>();
  const { accessToken, user } = useSession();
  const client = useQueryClient();
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const [joinMessage, setJoinMessage] = useState('');
  const contest = useQuery({
    queryKey: ['contest', id],
    refetchInterval: 15000,
    queryFn: async () => {
      const response = await authFetch(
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
      const response = await authFetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/standings`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('無法載入排行榜。');
      return (await response.json()) as { items: Standing[] };
    },
  });
  const participation = useQuery({
    queryKey: ['contest-participation', id, accessToken],
    enabled: Boolean(accessToken && contest.data),
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/participation`,
        { cache: 'no-store' },
      );
      if (!response.ok) throw new Error('無法載入參賽狀態。');
      return (await response.json()) as { joined: boolean };
    },
  });
  const problems = useQuery({
    queryKey: ['contest-problems', id, accessToken],
    enabled: Boolean(
      accessToken && contest.data && contest.data.status !== 'upcoming',
    ),
    queryFn: async () => {
      const response = await authFetch(
        `${API_BASE}/contests/${encodeURIComponent(id)}/problems`,
        {
          cache: 'no-store',
        },
      );
      if (response.status === 404) return [] as ContestProblem[];
      if (!response.ok) throw new Error('無法載入競賽題目。');
      return (await response.json()) as ContestProblem[];
    },
  });
  useEffect(() => {
    if (!accessToken) return;
    const socket = io(API_ORIGIN || undefined, {
      auth: (send) => send({ token: getAccessToken() }),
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
    const response = await authFetch(
      `${API_BASE}/contests/${encodeURIComponent(id)}/join`,
      { method: 'POST' },
    );
    setJoinMessage(response.ok ? '' : '無法加入競賽。');
    if (!response.ok) return;
    socketRef.current?.emit('contest.subscribe', { contestCode: id });
    for (const key of [
      'contest-participation',
      'contest-problems',
      'contest-standings',
    ])
      void client.invalidateQueries({ queryKey: [key, id] });
  }
  const open =
    contest.data?.status === 'upcoming' || contest.data?.status === 'running';
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-6 md:px-8">
      {contest.isPending && <p>正在載入競賽…</p>}
      {contest.isError && <p role="alert">找不到競賽。</p>}
      {contest.data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1>{contest.data.title}</h1>
            {open && !accessToken && (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white"
              >
                登入
              </Link>
            )}
            {open && participation.data?.joined && (
              <span className="text-sm font-semibold text-[var(--mars-success)]">
                ✓ 已加入
              </span>
            )}
            {open && participation.data?.joined === false && (
              <button
                type="button"
                onClick={() => void join()}
                className="h-9 rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white"
              >
                加入競賽
              </button>
            )}
          </div>
          <ContestTimeline
            startAt={contest.data.startAt}
            endAt={contest.data.endAt}
          />
          {joinMessage && (
            <p role="alert" className="mt-3 text-sm">
              {joinMessage}
            </p>
          )}
          {contest.data.description.trim() && (
            <p className="mt-6 whitespace-pre-wrap text-sm">
              {contest.data.description}
            </p>
          )}
          {contest.data.rules?.trim() && (
            <section className="mt-8">
              <h2 className="mb-3 text-xl">規則</h2>
              <p className="whitespace-pre-wrap text-sm">
                {contest.data.rules}
              </p>
            </section>
          )}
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
          {(participation.data?.joined || user?.role === 'admin') &&
            contest.data.status !== 'upcoming' && (
              <ContestSubmissions
                contestCode={contest.data.contestCode}
                problems={problems.data ?? []}
              />
            )}
          <h2 className="mb-3 mt-10 text-xl">排行榜</h2>
          {contest.data.status === 'upcoming' ? (
            <p>競賽開始後顯示排行榜。</p>
          ) : standings.isError ? (
            <p role="alert">無法載入排行榜。</p>
          ) : standings.data?.items.length ? (
            <Scoreboard
              items={standings.data.items}
              currentUserId={user?.id}
              problemHref={
                problems.data?.length
                  ? (label) =>
                      `/contests/${encodeURIComponent(id)}/problems/${label}`
                  : undefined
              }
            />
          ) : (
            <p>目前沒有排名資料。</p>
          )}
        </>
      )}
    </main>
  );
}
