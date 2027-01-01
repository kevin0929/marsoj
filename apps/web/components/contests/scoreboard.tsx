import Link from 'next/link';

export interface Standing {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  solved: number;
  penaltyMinutes: number;
  problems: ProblemResult[];
}

interface ProblemResult {
  problemVersionId: string;
  wrongAttempts: number;
  pendingAttempts: number;
  acceptedAtMinute: number | null;
  firstSolve: boolean;
}

const tones = {
  first: 'bg-[var(--mars-score-first)] text-white',
  solved: 'bg-[var(--mars-score-solved)] text-[var(--mars-score-solved-text)]',
  pending:
    'bg-[var(--mars-score-pending)] text-[var(--mars-score-pending-text)]',
  wrong: 'bg-[var(--mars-score-wrong)] text-[var(--mars-score-wrong-text)]',
};

const medals = [
  'bg-[var(--mars-score-gold)]',
  'bg-[var(--mars-score-silver)]',
  'bg-[var(--mars-score-bronze)]',
];

const legend = [
  ['first', '★', '首殺'],
  ['solved', '+', '通過'],
  ['wrong', '−', '答錯'],
  ['pending', '?', '評測中'],
] as const;

export function Scoreboard({
  items,
  currentUserId,
  problemHref,
}: {
  items: Standing[];
  currentUserId?: string;
  problemHref?: (label: string) => string;
}) {
  const columns = (items[0]?.problems ?? []).map((problem, index) => {
    const results = items.map((item) => item.problems[index]!);
    return {
      id: problem.problemVersionId,
      label: String.fromCharCode(65 + index),
      solved: results.filter((item) => item.acceptedAtMinute !== null).length,
      attempted: results.filter((item) => resultTone(item) !== null).length,
    };
  });
  return (
    <>
      <div className="relative overflow-x-auto rounded-lg border border-[var(--mars-border)] bg-white">
        <table
          aria-label="排行榜"
          className="w-full border-separate border-spacing-0 text-center text-sm tabular-nums"
        >
          <thead className="text-white">
            <tr className="[&>th]:h-14 [&>th]:bg-[var(--mars-sidebar)] [&>th]:text-xs [&>th]:font-medium">
              <th className="w-14 min-w-14">排名</th>
              <th className="sticky left-0 z-10 min-w-32 px-3 text-left">
                參賽者
              </th>
              <th className="w-14 min-w-14">解題</th>
              <th className="w-16 min-w-16 pr-2">罰時</th>
              {columns.map((column) => (
                <th
                  key={column.id}
                  className={`min-w-16 p-0 ${columns.length <= 4 ? 'w-36' : 'w-20'}`}
                >
                  <ProblemHeading
                    href={problemHref?.(column.label)}
                    label={column.label}
                    solved={column.solved}
                    attempted={column.attempted}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&>tr:not(:first-child)>*]:border-t [&>tr>*]:border-[var(--mars-border)]">
            {items.map((item) => {
              const own = item.userId === currentUserId;
              const background = own
                ? 'bg-[var(--mars-score-own)]'
                : 'bg-white';
              const medal = item.solved ? medals[item.rank - 1] : undefined;
              return (
                <tr
                  key={item.userId}
                  aria-current={own ? 'true' : undefined}
                  className={background}
                >
                  <td
                    className={
                      own ? 'shadow-[inset_4px_0_0_var(--mars-action)]' : ''
                    }
                  >
                    <span
                      className={`inline-flex size-7 items-center justify-center rounded-full font-semibold ${medal ?? 'text-[var(--mars-text-secondary)]'}`}
                    >
                      {item.rank}
                    </span>
                  </td>
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 h-13 max-w-48 px-3 text-left font-semibold leading-snug ${background}`}
                  >
                    <span className="block truncate" title={item.username}>
                      {item.username}
                      {own && <span className="sr-only">（我）</span>}
                    </span>
                    {item.displayName !== item.username && (
                      <span
                        className="block truncate text-xs font-normal text-[var(--mars-text-secondary)]"
                        title={item.displayName}
                      >
                        {item.displayName}
                      </span>
                    )}
                  </th>
                  <td className="font-heading text-lg font-bold text-[var(--mars-primary)]">
                    {item.solved}
                  </td>
                  <td className="pr-2 font-mono text-[var(--mars-text-secondary)]">
                    {item.penaltyMinutes}
                  </td>
                  {item.problems.map((problem, index) => (
                    <ResultCell
                      key={problem.problemVersionId}
                      label={columns[index]!.label}
                      result={problem}
                    />
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul
        aria-label="圖例"
        className="mt-3 flex flex-wrap justify-end gap-4 text-xs text-[var(--mars-text-secondary)]"
      >
        {legend.map(([tone, mark, label]) => (
          <li key={tone} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-flex size-5 items-center justify-center rounded font-semibold ${tones[tone]}`}
            >
              {mark}
            </span>
            {label}
          </li>
        ))}
      </ul>
    </>
  );
}

function ProblemHeading({
  href,
  label,
  solved,
  attempted,
}: {
  href?: string;
  label: string;
  solved: number;
  attempted: number;
}) {
  const content = (
    <>
      <span className="font-heading text-base font-bold leading-none">
        {label}
      </span>
      <span
        className="mt-1.5 text-[0.6875rem] leading-none opacity-80"
        title={`${solved} 人通過，${attempted} 人嘗試`}
      >
        <span className="sr-only">通過／嘗試 </span>
        {solved}/{attempted}
      </span>
    </>
  );
  const className = 'flex h-14 flex-col items-center justify-center';
  return href ? (
    <Link
      href={href}
      className={`${className} transition-colors hover:bg-[var(--mars-sidebar-active)] focus-visible:-outline-offset-4 focus-visible:outline-white`}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

function resultTone(result: ProblemResult): keyof typeof tones | null {
  if (result.acceptedAtMinute !== null)
    return result.firstSolve ? 'first' : 'solved';
  if (result.pendingAttempts) return 'pending';
  return result.wrongAttempts ? 'wrong' : null;
}

function ResultCell({
  label,
  result,
}: {
  label: string;
  result: ProblemResult;
}) {
  const tone = resultTone(result);
  if (!tone)
    return (
      <td className="text-[var(--mars-score-idle)]">
        <span className="sr-only">{label} 未嘗試</span>
        <span aria-hidden="true">·</span>
      </td>
    );
  const { acceptedAtMinute, wrongAttempts } = result;
  const wrong = wrongAttempts ? `，答錯 ${wrongAttempts} 次` : '';
  const description =
    acceptedAtMinute !== null
      ? `${result.firstSolve ? '首殺' : '通過'}，第 ${acceptedAtMinute} 分鐘${wrong}`
      : `${tone === 'pending' ? '評測中' : '未通過'}${wrong}`;
  return (
    <td className="px-0.5 py-1 last:pr-1" title={`${label} ${description}`}>
      <span className="sr-only">
        {label} {description}
      </span>
      <span
        aria-hidden="true"
        className={`mx-auto flex h-11 flex-col items-center justify-center rounded-md leading-none ${tones[tone]}`}
      >
        <span className="font-semibold">
          {acceptedAtMinute !== null
            ? `${result.firstSolve ? '★ ' : ''}+${wrongAttempts || ''}`
            : [wrongAttempts && `−${wrongAttempts}`, tone === 'pending' && '?']
                .filter(Boolean)
                .join(' ')}
        </span>
        {acceptedAtMinute !== null && (
          <span className="mt-1 font-mono text-xs">
            {formatMinute(acceptedAtMinute)}
          </span>
        )}
      </span>
    </td>
  );
}

function formatMinute(minute: number) {
  return `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
}
