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

test('publishing changes only eligible drafts atomically', async () => {
  const findOneAndUpdate = jestApi.fn().mockResolvedValue({
    _id: new Types.ObjectId(),
    status: 'upcoming',
  });
  const service = new ContestsService({ findOneAndUpdate }, {}, {});
  await expect(service.publish('spring26')).resolves.toMatchObject({
    status: 'upcoming',
  });
  expect(findOneAndUpdate.mock.calls[0][0]).toMatchObject({
    contestCode: 'SPRING26',
    status: 'draft',
    'problems.0': { $exists: true },
  });
  expect(findOneAndUpdate.mock.calls[0][1]).toEqual({
    $set: { status: 'upcoming' },
  });
});

test('creation locks existing versions in requested order and starts as draft', async () => {
  const problemA = new Types.ObjectId();
  const problemB = new Types.ObjectId();
  const versionA = new Types.ObjectId();
  const versionB = new Types.ObjectId();
  const versions = [
    { _id: versionB, problemId: problemB },
    { _id: versionA, problemId: problemA },
  ];
  const lean = jestApi.fn().mockResolvedValue(versions);
  const select = jestApi.fn().mockReturnValue({ lean });
  const find = jestApi.fn().mockReturnValue({ select });
  const create = jestApi.fn().mockImplementation(async (input) => ({
    _id: new Types.ObjectId(),
    contestCode: input.contestCode,
  }));
  const service = new ContestsService({ create }, {}, { find });
  await service.create(new Types.ObjectId(), {
    contestCode: 'spring26',
    title: 'Spring',
    startAt: new Date('2026-01-01T10:00:00Z'),
    endAt: new Date('2026-01-01T12:00:00Z'),
    visibility: 'public',
    problemVersionIds: [String(versionA), String(versionB)],
  });
  expect(create.mock.calls[0][0]).toMatchObject({
    contestCode: 'SPRING26',
    status: 'draft',
    problems: [
      { problemId: problemA, problemVersionId: versionA, label: 'A' },
      { problemId: problemB, problemVersionId: versionB, label: 'B' },
    ],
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
