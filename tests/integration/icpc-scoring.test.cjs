const {
  calculateIcpcStandings,
} = require('../../apps/api/dist/contests/icpc-scoring');
const { expect, test } = require('@jest/globals');

const startAt = new Date('2026-01-01T10:00:00.000Z');
const endAt = new Date('2026-01-01T12:00:00.000Z');
const at = (minutes, seconds = 0) =>
  new Date(startAt.getTime() + minutes * 60_000 + seconds * 1000);
const entry = (id, userId, problemVersionId, status, submittedAt) => ({
  id,
  contestId: 'contest-1',
  userId,
  problemVersionId,
  status,
  submittedAt,
});

test('uses submission time, wrong attempt penalty, and shared ranks', () => {
  const standings = calculateIcpcStandings({
    contestId: 'contest-1',
    startAt,
    endAt,
    participantIds: ['alice', 'bob', 'carol'],
    problemVersionIds: ['A', 'B'],
    submissions: [
      entry('5', 'alice', 'A', 'accepted', at(31, 59)),
      entry('2', 'alice', 'A', 'compilation_error', at(3)),
      entry('1', 'alice', 'A', 'wrong_answer', at(2)),
      entry('4', 'bob', 'A', 'accepted', at(51)),
      entry('6', 'alice', 'A', 'wrong_answer', at(40)),
      entry('3', 'alice', 'B', 'wrong_answer', at(4)),
      entry('7', 'carol', 'A', 'accepted', at(51)),
    ],
  });
  expect(
    standings.map(({ userId, rank, solved, penaltyMinutes }) => ({
      userId,
      rank,
      solved,
      penaltyMinutes,
    })),
  ).toEqual([
    { userId: 'alice', rank: 1, solved: 1, penaltyMinutes: 51 },
    { userId: 'bob', rank: 1, solved: 1, penaltyMinutes: 51 },
    { userId: 'carol', rank: 1, solved: 1, penaltyMinutes: 51 },
  ]);
  expect(standings[0].problems).toEqual([
    {
      problemVersionId: 'A',
      wrongAttempts: 1,
      pendingAttempts: 0,
      acceptedAtMinute: 31,
      firstSolve: true,
    },
    {
      problemVersionId: 'B',
      wrongAttempts: 1,
      pendingAttempts: 0,
      acceptedAtMinute: null,
      firstSolve: false,
    },
  ]);
});

test('ignores practice, non-participants and submissions outside time window', () => {
  const standings = calculateIcpcStandings({
    contestId: 'contest-1',
    startAt,
    endAt,
    participantIds: ['alice'],
    problemVersionIds: ['A'],
    submissions: [
      entry('1', 'alice', 'A', 'accepted', at(-1)),
      entry('2', 'alice', 'B', 'accepted', at(1)),
      entry('3', 'guest', 'A', 'accepted', at(2)),
      entry('4', 'alice', 'A', 'accepted', endAt),
      entry('5', 'alice', 'A', 'pending', at(3)),
      entry('6', 'alice', 'A', 'internal_error', at(4)),
      { ...entry('7', 'alice', 'A', 'accepted', at(5)), contestId: null },
      { ...entry('8', 'alice', 'A', 'accepted', at(6)), contestId: 'other' },
    ],
  });
  expect(standings).toEqual([
    {
      rank: 1,
      userId: 'alice',
      solved: 0,
      penaltyMinutes: 0,
      problems: [
        {
          problemVersionId: 'A',
          wrongAttempts: 0,
          pendingAttempts: 1,
          acceptedAtMinute: null,
          firstSolve: false,
        },
      ],
    },
  ]);
});

test('counts an accepted submission made before end even if judged later', () => {
  const standings = calculateIcpcStandings({
    contestId: 'contest-1',
    startAt,
    endAt,
    participantIds: ['alice', 'bob'],
    problemVersionIds: ['A'],
    submissions: [
      entry('b', 'alice', 'A', 'wrong_answer', at(119)),
      {
        ...entry('a', 'alice', 'A', 'accepted', at(119)),
        judgedAt: new Date(endAt.getTime() + 60_000),
      },
      entry('c', 'bob', 'A', 'accepted', at(119)),
    ],
  });
  expect(standings[0]).toMatchObject({
    userId: 'alice',
    solved: 1,
    penaltyMinutes: 119,
  });
  expect(standings[1]).toMatchObject({
    userId: 'bob',
    solved: 1,
    penaltyMinutes: 119,
  });
  expect(standings[0].rank).toBe(standings[1].rank);
});

test('uses the configured wrong-answer penalty', () => {
  const [standing] = calculateIcpcStandings({
    contestId: 'contest-1',
    wrongPenaltyMinutes: 10,
    startAt,
    endAt,
    participantIds: ['alice'],
    problemVersionIds: ['A'],
    submissions: [
      entry('1', 'alice', 'A', 'wrong_answer', at(1)),
      entry('2', 'alice', 'A', 'accepted', at(5)),
    ],
  });
  expect(standing.penaltyMinutes).toBe(15);
});

test('marks one first solve per problem and pending work only while unsolved', () => {
  const standings = calculateIcpcStandings({
    contestId: 'contest-1',
    startAt,
    endAt,
    participantIds: ['alice', 'bob'],
    problemVersionIds: ['A', 'B'],
    submissions: [
      entry('1', 'alice', 'A', 'accepted', at(5, 30)),
      entry('2', 'bob', 'A', 'accepted', at(5, 10)),
      entry('3', 'alice', 'B', 'pending', at(6)),
      entry('4', 'alice', 'B', 'judging', at(7)),
      entry('5', 'bob', 'B', 'pending', at(6)),
      entry('6', 'bob', 'B', 'accepted', at(8)),
    ],
  });
  const cells = Object.fromEntries(
    standings.map(({ userId, problems }) => [
      userId,
      problems.map((item) => [item.firstSolve, item.pendingAttempts]),
    ]),
  );
  expect(cells).toEqual({
    alice: [
      [false, 0],
      [false, 2],
    ],
    bob: [
      [true, 0],
      [true, 0],
    ],
  });
});
