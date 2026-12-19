const { expect, test } = require('@jest/globals');
const { model, Types } = require('mongoose');
const {
  Contest,
  ContestSchema,
} = require('../../apps/api/dist/contests/contest.schema');

const ContestModel = model(Contest.name, ContestSchema);
const firstProblem = () => ({
  problemId: new Types.ObjectId(),
  problemVersionId: new Types.ObjectId(),
  label: 'A',
});
const validContest = () =>
  new ContestModel({
    contestCode: 'C1',
    title: 'Competition',
    startAt: new Date('2026-01-01T10:00:00Z'),
    endAt: new Date('2026-01-01T12:00:00Z'),
    visibility: 'public',
    createdBy: new Types.ObjectId(),
    problems: [firstProblem()],
  });

test('contest accepts a valid version lock and time window', async () => {
  await expect(validContest().validate()).resolves.toBeUndefined();
});

test('contest rejects invalid time windows and duplicate problem labels', async () => {
  const contest = validContest();
  contest.endAt = contest.startAt;
  await expect(contest.validate()).rejects.toMatchObject({
    errors: { endAt: expect.anything() },
  });
  contest.endAt = new Date('2026-01-01T12:00:00Z');
  contest.problems.push({ ...firstProblem(), label: 'A' });
  await expect(contest.validate()).rejects.toMatchObject({
    errors: { problems: expect.anything() },
  });
});
