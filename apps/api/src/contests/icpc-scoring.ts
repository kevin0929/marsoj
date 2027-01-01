import type { SubmissionStatus } from '@marsoj/shared-types';

export interface RankedSubmission {
  id: string;
  contestId: string | null;
  userId: string;
  problemVersionId: string;
  status: SubmissionStatus;
  submittedAt: Date;
}

export interface ProblemStanding {
  problemVersionId: string;
  wrongAttempts: number;
  /** Submissions still being judged; always 0 once the problem is solved. */
  pendingAttempts: number;
  acceptedAtMinute: number | null;
  /** The first accepted submission for this problem in the contest. */
  firstSolve: boolean;
}

export interface ContestStanding {
  rank: number;
  userId: string;
  solved: number;
  penaltyMinutes: number;
  problems: ProblemStanding[];
}

const penaltyStatuses = new Set<SubmissionStatus>([
  'wrong_answer',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'runtime_error',
  'output_limit_exceeded',
]);

export function calculateIcpcStandings(input: {
  contestId: string;
  wrongPenaltyMinutes?: number;
  startAt: Date;
  endAt: Date;
  participantIds: string[];
  problemVersionIds: string[];
  submissions: RankedSubmission[];
}): ContestStanding[] {
  const participantIds = new Set(input.participantIds);
  const problemVersionIds = new Set(input.problemVersionIds);
  const standings = new Map<string, ContestStanding>();
  for (const userId of input.participantIds) {
    standings.set(userId, {
      rank: 0,
      userId,
      solved: 0,
      penaltyMinutes: 0,
      problems: input.problemVersionIds.map((problemVersionId) => ({
        problemVersionId,
        wrongAttempts: 0,
        pendingAttempts: 0,
        acceptedAtMinute: null,
        firstSolve: false,
      })),
    });
  }

  const ordered = input.submissions
    .filter(
      (submission) =>
        submission.contestId === input.contestId &&
        participantIds.has(submission.userId) &&
        problemVersionIds.has(submission.problemVersionId) &&
        submission.submittedAt >= input.startAt &&
        submission.submittedAt < input.endAt,
    )
    .sort(
      (left, right) =>
        left.submittedAt.getTime() - right.submittedAt.getTime() ||
        left.id.localeCompare(right.id),
    );

  const solvedProblems = new Set<string>();
  for (const submission of ordered) {
    const standing = standings.get(submission.userId)!;
    const problem = standing.problems.find(
      (item) => item.problemVersionId === submission.problemVersionId,
    )!;
    if (problem.acceptedAtMinute !== null) continue;
    if (penaltyStatuses.has(submission.status)) {
      problem.wrongAttempts += 1;
    } else if (
      submission.status === 'pending' ||
      submission.status === 'judging'
    ) {
      problem.pendingAttempts += 1;
    } else if (submission.status === 'accepted') {
      const acceptedAtMinute = Math.floor(
        (submission.submittedAt.getTime() - input.startAt.getTime()) / 60_000,
      );
      problem.acceptedAtMinute = acceptedAtMinute;
      problem.pendingAttempts = 0;
      problem.firstSolve = !solvedProblems.has(problem.problemVersionId);
      solvedProblems.add(problem.problemVersionId);
      standing.solved += 1;
      standing.penaltyMinutes +=
        acceptedAtMinute +
        problem.wrongAttempts * (input.wrongPenaltyMinutes ?? 20);
    }
  }

  const result = [...standings.values()].sort(
    (left, right) =>
      right.solved - left.solved ||
      left.penaltyMinutes - right.penaltyMinutes ||
      left.userId.localeCompare(right.userId),
  );
  result.forEach((standing, index) => {
    const previous = result[index - 1];
    standing.rank =
      previous &&
      previous.solved === standing.solved &&
      previous.penaltyMinutes === standing.penaltyMinutes
        ? previous.rank
        : index + 1;
  });
  return result;
}
