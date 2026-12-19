'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

interface Props {
  totalSubmissions: number;
  acceptedSubmissions: number;
  solvedUsers: number;
  acceptanceRate: number | null;
  embedded?: boolean;
}

export function ProblemStats({
  totalSubmissions,
  acceptedSubmissions,
  solvedUsers,
  acceptanceRate,
  embedded = false,
}: Props) {
  const chartData = [
    {
      name: '通過',
      value: acceptedSubmissions,
      color: 'var(--mars-success)',
    },
    {
      name: '未通過',
      value: Math.max(0, totalSubmissions - acceptedSubmissions),
      color: '#e2e4e7',
    },
  ];
  return (
    <section
      id="problem-stats"
      className={
        embedded
          ? 'min-w-0'
          : 'scroll-mt-24 mt-6 rounded-lg border border-[var(--mars-border)] bg-white p-4'
      }
    >
      <h2 className="text-lg">評測統計</h2>
      {totalSubmissions ? (
        <div className="mt-4 grid items-center gap-4 sm:grid-cols-[8rem_1fr]">
          <div
            className="h-28 w-28"
            aria-label={`通過率 ${acceptanceRate === null ? '無資料' : `${(acceptanceRate * 100).toFixed(1)}%`}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={29}
                  outerRadius={48}
                  stroke="none"
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[var(--mars-text-secondary)]">通過率</dt>
              <dd className="mt-1 text-xl font-semibold text-[var(--mars-text-primary)]">
                {acceptanceRate === null
                  ? '無資料'
                  : `${(acceptanceRate * 100).toFixed(1)}%`}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--mars-text-secondary)]">通過次數</dt>
              <dd className="mt-1 text-xl font-semibold text-[var(--mars-text-primary)]">
                {acceptedSubmissions}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--mars-text-secondary)]">有效評測</dt>
              <dd className="mt-1 text-xl font-semibold text-[var(--mars-text-primary)]">
                {totalSubmissions}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--mars-text-secondary)]">解題人數</dt>
              <dd className="mt-1 text-xl font-semibold text-[var(--mars-text-primary)]">
                {solvedUsers}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-[var(--mars-surface)] px-4 py-5 text-sm text-[var(--mars-text-secondary)]">
          尚無完成的正式評測。
        </p>
      )}
    </section>
  );
}
