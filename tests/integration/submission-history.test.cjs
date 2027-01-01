const { expect, jest: jestApi, test } = require('@jest/globals');
const { Types } = require('mongoose');
const {
  SubmissionsService,
} = require('../../apps/api/dist/submissions/submissions.service');

function createService(contest) {
  const query = {};
  for (const method of ['select', 'populate', 'sort', 'skip', 'limit'])
    query[method] = () => query;
  query.lean = async () => [];
  const find = jestApi.fn(() => query);
  const countDocuments = jestApi.fn(async () => 0);
  const findOne = () => ({ select: () => ({ lean: async () => contest }) });
  const service = new SubmissionsService(
    { find, countDocuments },
    {},
    {},
    {},
    {},
    {},
    { findOne },
  );
  return { service, find, countDocuments };
}

const page = { page: 1, pageSize: 15 };
const userId = new Types.ObjectId();
const contest = { _id: new Types.ObjectId() };

test('practice history leaves out contest submissions', async () => {
  const { service, find, countDocuments } = createService(contest);
  await service.list(userId, page);
  expect(find).toHaveBeenLastCalledWith({ contestId: null, userId });
  expect(countDocuments).toHaveBeenLastCalledWith({ contestId: null, userId });
  await service.listAll(page);
  expect(find).toHaveBeenLastCalledWith({ contestId: null });
});

test('contest history only covers that contest and keeps the owner filter', async () => {
  const { service, find } = createService(contest);
  await service.list(userId, { ...page, contestCode: 'c1' });
  expect(find).toHaveBeenLastCalledWith({ contestId: contest._id, userId });
  await service.listAll({ ...page, contestCode: 'c1', scope: 'all' });
  expect(find).toHaveBeenLastCalledWith({ contestId: contest._id });
});

test('an unknown contest returns nothing instead of practice history', async () => {
  const { service, find } = createService(null);
  await expect(
    service.list(userId, { ...page, contestCode: 'nope' }),
  ).resolves.toMatchObject({ items: [], total: 0 });
  expect(find).not.toHaveBeenCalled();
});

test('judging management can still see everything', async () => {
  const { service, find } = createService(contest);
  await service.listAll({ ...page, scope: 'all' });
  expect(find).toHaveBeenLastCalledWith({});
});

test('problem statistics leave out contest submissions', async () => {
  const problem = { _id: new Types.ObjectId() };
  const countDocuments = jestApi.fn(async (filter) =>
    filter.status === 'accepted' ? 1 : 4,
  );
  const distinct = jestApi.fn(async () => [userId]);
  const service = new SubmissionsService(
    { countDocuments, distinct },
    {},
    { findOne: () => ({ select: () => ({ lean: async () => problem }) }) },
  );
  await expect(service.stats('A101')).resolves.toEqual({
    totalSubmissions: 4,
    acceptedSubmissions: 1,
    solvedUsers: 1,
    acceptanceRate: 0.25,
  });
  const practice = { problemId: problem._id, contestId: null };
  for (const [filter] of countDocuments.mock.calls)
    expect(filter).toMatchObject(practice);
  expect(distinct).toHaveBeenCalledWith('userId', {
    ...practice,
    status: 'accepted',
  });
});
