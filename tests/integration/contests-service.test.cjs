const { expect, jest: jestApi, test } = require('@jest/globals');
const { Types } = require('mongoose');
const {
  ContestsService,
  effectiveContestStatus,
} = require('../../apps/api/dist/contests/contests.service');

test('public queries constrain visibility and status and project safe fields', async () => {
  const lean = jestApi.fn().mockResolvedValue([]);
  const limit = jestApi.fn().mockReturnValue({ lean });
  const skip = jestApi.fn().mockReturnValue({ limit });
  const sort = jestApi.fn().mockReturnValue({ skip });
  const select = jestApi.fn().mockReturnValue({ sort });
  const find = jestApi.fn().mockReturnValue({ select });
  const countDocuments = jestApi.fn().mockResolvedValue(0);
  const service = new ContestsService({ find, countDocuments }, {}, {});
  await expect(service.listPublic(2, 10)).resolves.toMatchObject({
    page: 2,
    pageSize: 10,
    total: 0,
  });
  expect(find).toHaveBeenCalledWith({
    visibility: 'public',
    status: { $in: ['upcoming', 'running', 'ended', 'finalized'] },
  });
  expect(select).toHaveBeenCalledWith(
    'contestCode title startAt endAt status visibility',
  );
  expect(skip).toHaveBeenCalledWith(10);
  expect(limit).toHaveBeenCalledWith(10);
  expect(countDocuments).toHaveBeenCalledWith(find.mock.calls[0][0]);
});

test('effective status follows server time without finalizing pending results', () => {
  const start = new Date('2026-01-01T10:00:00Z');
  const end = new Date('2026-01-01T12:00:00Z');
  expect(
    effectiveContestStatus(
      'upcoming',
      start,
      end,
      new Date('2026-01-01T09:59:59Z'),
    ),
  ).toBe('upcoming');
  expect(effectiveContestStatus('upcoming', start, end, start)).toBe('running');
  expect(effectiveContestStatus('upcoming', start, end, end)).toBe('ended');
  expect(effectiveContestStatus('finalized', start, end, end)).toBe(
    'finalized',
  );
});

const snapshot = (problemCode, overrides = {}) => ({
  problemCode,
  timeLimitMs: 1000,
  memoryLimitKiB: 65_536,
  allowedLanguages: ['cpp', 'python'],
  ...overrides,
});

// Fakes the problem and version collections used to lock contest problems.
function problemModels(snapshots) {
  const rows = snapshots.map((item) => ({
    problem: {
      _id: new Types.ObjectId(),
      problemCode: item.problemCode,
      currentVersionId: new Types.ObjectId(),
    },
    snapshot: item,
  }));
  const chain = (result) => ({ select: () => ({ lean: async () => result }) });
  return {
    rows,
    problems: {
      find: jestApi.fn((filter) =>
        chain(
          rows
            .map((row) => row.problem)
            .filter((item) => filter.problemCode.$in.includes(item.problemCode))
            .reverse(),
        ),
      ),
    },
    versions: {
      find: jestApi.fn((filter) =>
        chain(
          rows
            .filter((row) =>
              filter._id.$in.some((id) =>
                id.equals(row.problem.currentVersionId),
              ),
            )
            .map((row) => ({
              _id: row.problem.currentVersionId,
              snapshot: row.snapshot,
            })),
        ),
      ),
    },
  };
}

const createInput = {
  contestCode: 'spring26',
  title: 'Spring',
  startAt: new Date('2026-01-01T10:00:00Z'),
  endAt: new Date('2026-01-01T12:00:00Z'),
};

test('creation locks current versions in requested order and starts as a public draft', async () => {
  const { rows, problems, versions } = problemModels([
    snapshot('A1'),
    snapshot('B1'),
  ]);
  const create = jestApi.fn().mockImplementation(async (input) => ({
    _id: new Types.ObjectId(),
    contestCode: input.contestCode,
  }));
  const service = new ContestsService({ create }, {}, versions, {}, problems);
  await service.create(new Types.ObjectId(), {
    ...createInput,
    problemCodes: ['b1', 'A1'],
  });
  expect(create.mock.calls[0][0]).toMatchObject({
    contestCode: 'SPRING26',
    status: 'draft',
    visibility: 'public',
    problems: [
      {
        problemId: rows[1].problem._id,
        problemVersionId: rows[1].problem.currentVersionId,
        label: 'A',
      },
      {
        problemId: rows[0].problem._id,
        problemVersionId: rows[0].problem.currentVersionId,
        label: 'B',
      },
    ],
  });
  expect(problems.find.mock.calls[0][0].status).toEqual({
    $in: ['published', 'hidden'],
  });
});

test('creation rejects problems that cannot be used in the contest', async () => {
  const { problems, versions } = problemModels([
    snapshot('A1'),
    snapshot('SLOW', { timeLimitMs: 10_000_000 }),
  ]);
  const create = jestApi.fn();
  const service = new ContestsService({ create }, {}, versions, {}, problems);
  const attempt = (input) =>
    service.create(new Types.ObjectId(), { ...createInput, ...input });
  await expect(attempt({ problemCodes: ['A1', 'a1'] })).rejects.toThrow(
    '不可重複',
  );
  await expect(attempt({ problemCodes: ['NOPE'] })).rejects.toThrow('NOPE');
  await expect(attempt({ problemCodes: ['SLOW'] })).rejects.toThrow(
    '超過評測上限',
  );
  await expect(
    attempt({ problemCodes: ['A1'], allowedLanguages: ['java'] }),
  ).rejects.toThrow('A1 不支援');
  expect(create).not.toHaveBeenCalled();
});

function editableContest(status, startOffset, endOffset) {
  const contest = {
    _id: new Types.ObjectId(),
    contestCode: 'SPRING26',
    title: 'Spring',
    description: '',
    rules: '',
    status,
    visibility: 'public',
    startAt: new Date(Date.now() + startOffset),
    endAt: new Date(Date.now() + endOffset),
    updatedAt: new Date(),
    penaltyMinutes: 20,
    allowedLanguages: [],
    problems: [],
  };
  const updateOne = jestApi.fn().mockResolvedValue({ matchedCount: 1 });
  const { problems, versions } = problemModels([snapshot('A1')]);
  const service = new ContestsService(
    { findOne: () => ({ lean: async () => contest }), updateOne },
    {},
    versions,
    {},
    problems,
  );
  return { contest, updateOne, service };
}

const HOUR = 3_600_000;

test('a running contest keeps its problems, start time and scoring fixed', async () => {
  const { contest, updateOne, service } = editableContest(
    'upcoming',
    -HOUR,
    HOUR,
  );
  for (const change of [
    { problemCodes: ['A1'] },
    { startAt: new Date() },
    { penaltyMinutes: 0 },
    { allowedLanguages: ['cpp'] },
  ])
    await expect(service.update('spring26', change)).rejects.toThrow(
      '競賽開始後',
    );
  await expect(
    service.update('spring26', { endAt: new Date(Date.now() - 1000) }),
  ).rejects.toThrow('結束時間必須晚於現在');
  expect(updateOne).not.toHaveBeenCalled();

  const endAt = new Date(Date.now() + 2 * HOUR);
  await service.update('spring26', { endAt });
  expect(updateOne.mock.calls[0][0]).toEqual({
    _id: contest._id,
    status: 'upcoming',
    updatedAt: contest.updatedAt,
  });
  expect(updateOne.mock.calls[0][1].$set).toMatchObject({
    endAt,
    startAt: contest.startAt,
  });
});

test('published and finished contests reject unsafe edits', async () => {
  const upcoming = editableContest('upcoming', HOUR, 2 * HOUR);
  await expect(
    upcoming.service.update('spring26', { problemCodes: [] }),
  ).rejects.toThrow('至少需要一題');
  await expect(
    upcoming.service.update('spring26', {
      problemCodes: ['A1'],
      startAt: new Date(Date.now() - 1000),
    }),
  ).rejects.toThrow('開始時間必須晚於現在');
  for (const [status, start, end] of [
    ['upcoming', -2 * HOUR, -HOUR],
    ['cancelled', HOUR, 2 * HOUR],
  ])
    await expect(
      editableContest(status, start, end).service.update('spring26', {
        title: 'New',
      }),
    ).rejects.toThrow('不能編輯');
});

test('publishing keeps a future start time and starts an overdue contest now', async () => {
  const future = editableContest('draft', HOUR, 2 * HOUR);
  future.contest.problems = [{ label: 'A' }];
  await expect(future.service.publish('spring26')).resolves.toMatchObject({
    status: 'upcoming',
    startAt: future.contest.startAt,
  });
  expect(future.updateOne.mock.calls[0]).toEqual([
    {
      _id: future.contest._id,
      status: 'draft',
      updatedAt: future.contest.updatedAt,
    },
    { $set: { status: 'upcoming', startAt: future.contest.startAt } },
  ]);

  const overdue = editableContest('draft', -HOUR, HOUR);
  overdue.contest.problems = [{ label: 'A' }];
  const before = Date.now();
  const result = await overdue.service.publish('spring26');
  expect(result.status).toBe('running');
  expect(result.startAt.getTime()).toBeGreaterThanOrEqual(before);
});

test('publishing explains why a contest cannot be published', async () => {
  const attempt = (status, end, problems) => {
    const { contest, service } = editableContest(status, -2 * HOUR, end);
    contest.problems = problems;
    return service.publish('spring26');
  };
  const problems = [{ label: 'A' }];
  await expect(attempt('draft', HOUR, [])).rejects.toThrow('請先加入題目');
  await expect(attempt('draft', -HOUR, problems)).rejects.toThrow(
    '結束時間已過',
  );
  await expect(attempt('upcoming', HOUR, problems)).rejects.toThrow('只有草稿');
});

test('only an unfinished contest can be cancelled', async () => {
  const updateOne = jestApi.fn().mockResolvedValue({ matchedCount: 0 });
  const service = new ContestsService(
    { updateOne, exists: async () => ({ _id: 1 }) },
    {},
    {},
  );
  await expect(service.cancel('spring26')).rejects.toThrow('不能取消');
  expect(updateOne.mock.calls[0][0].$or[1]).toEqual({
    status: { $in: ['upcoming', 'running'] },
    endAt: { $gt: expect.any(Date) },
  });
});

test('joining is scoped to public unexpired contests and is idempotent', async () => {
  const contestId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const lean = jestApi.fn().mockResolvedValue({ _id: contestId });
  const select = jestApi.fn().mockReturnValue({ lean });
  const findOne = jestApi.fn().mockReturnValue({ select });
  const updateOne = jestApi.fn().mockResolvedValue({ acknowledged: true });
  const service = new ContestsService({ findOne }, { updateOne }, {});
  await expect(service.joinPublic('spring26', userId)).resolves.toEqual({
    contestId: String(contestId),
    joined: true,
  });
  expect(findOne.mock.calls[0][0]).toMatchObject({
    contestCode: 'SPRING26',
    visibility: 'public',
    status: { $in: ['upcoming', 'running'] },
    endAt: { $gt: expect.any(Date) },
  });
  expect(updateOne).toHaveBeenCalledWith(
    { contestId, userId },
    { $setOnInsert: { contestId, userId } },
    { upsert: true },
  );
});
