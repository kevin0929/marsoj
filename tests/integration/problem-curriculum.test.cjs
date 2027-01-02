const { expect, jest: jestApi, test } = require('@jest/globals');
const {
  ProblemsService,
} = require('../../apps/api/dist/problems/problems.service');

test('the public list filters by level and sorts before pagination', async () => {
  const cursor = {
    select: jestApi.fn().mockReturnThis(),
    sort: jestApi.fn().mockReturnThis(),
    skip: jestApi.fn().mockReturnThis(),
    limit: jestApi.fn().mockReturnThis(),
    lean: jestApi.fn().mockResolvedValue([]),
  };
  const problems = {
    find: jestApi.fn().mockReturnValue(cursor),
    countDocuments: jestApi.fn().mockResolvedValue(31),
  };
  const service = new ProblemsService(problems, {});
  await expect(
    service.list({ page: 2, pageSize: 20, tag: '中高級' }),
  ).resolves.toMatchObject({ total: 31 });
  const filter = { status: 'published', tags: '中高級' };
  expect(problems.find).toHaveBeenCalledWith(filter);
  expect(problems.countDocuments).toHaveBeenCalledWith(filter);
  expect(cursor.sort).toHaveBeenCalledWith({
    curriculumPriority: -1,
    problemCode: 1,
  });
  expect(cursor.skip).toHaveBeenCalledWith(20);
  expect(cursor.limit).toHaveBeenCalledWith(20);
});
