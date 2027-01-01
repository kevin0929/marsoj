'use client';

import { useEffect, useState } from 'react';

export function ContestTimeline({
  startAt,
  endAt,
}: {
  startAt: string;
  endAt: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  const phase = now < start ? 'upcoming' : now < end ? 'running' : 'ended';
  const progress = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const percent = progress * 100;
  const { days, time } = splitDuration(
    (phase === 'upcoming' ? start : end) - now,
  );

  return (
    <section aria-label="比賽時間" className="mt-6">
      <div className="flex items-end justify-between gap-4">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${phase === 'running' ? 'bg-[var(--mars-action)]' : 'bg-[var(--mars-score-idle)]'}`}
          />
          {{ upcoming: '即將開始', running: '進行中', ended: '已結束' }[phase]}
        </span>
        {phase !== 'ended' && (
          <span className="flex items-baseline gap-2">
            <span className="text-sm text-[var(--mars-text-secondary)]">
              {phase === 'upcoming' ? '距離開始' : '剩餘'}
              {days > 0 && (
                <>
                  {' '}
                  <strong className="font-mono text-2xl font-semibold leading-none text-[var(--mars-primary)] md:text-3xl">
                    {days}
                  </strong>{' '}
                  天
                </>
              )}
            </span>
            <span className="font-mono text-2xl font-semibold leading-none tracking-tight tabular-nums text-[var(--mars-primary)] md:text-3xl">
              {time}
            </span>
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="比賽進度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(percent)}
        className="relative mt-3 h-2.5 rounded-full bg-[var(--mars-border)]"
      >
        <div
          className={`h-full rounded-full ${phase === 'ended' ? 'bg-[var(--mars-score-idle)]' : 'bg-[var(--mars-primary)]'}`}
          style={{ width: `${percent}%` }}
        />
        {phase === 'running' && (
          <span
            aria-hidden="true"
            className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-[var(--mars-action)] shadow-[0_0_0_1px_var(--mars-primary)]"
            style={{ left: `clamp(0.625rem, ${percent}%, 100% - 0.625rem)` }}
          />
        )}
      </div>
      <div className="mt-2.5 flex justify-between text-xs tabular-nums text-[var(--mars-text-secondary)]">
        <time dateTime={startAt}>{formatTime(startAt)}</time>
        <time dateTime={endAt}>{formatTime(endAt)}</time>
      </div>
    </section>
  );
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

function splitDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(seconds / 86_400);
  const time = [
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
  return { days, time };
}
