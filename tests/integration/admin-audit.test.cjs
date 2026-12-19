const { expect, jest: jestApi, test } = require('@jest/globals');
const { Buffer } = require('node:buffer');
const { Types } = require('mongoose');
const {
  AdminProblemsController,
} = require('../../apps/api/dist/problems/problems.controller');
const {
  AdminContestsController,
} = require('../../apps/api/dist/contests/contests.controller');

test('problem publish and testcase upload record actor without content', async () => {
  const actorId = new Types.ObjectId();
  const audit = { create: jestApi.fn().mockResolvedValue({}) };
  const publish = jestApi.fn().mockResolvedValue({ status: 'published' });
  const upload = jestApi.fn().mockResolvedValue({ files: 2 });
  const controller = new AdminProblemsController(
    { publish },
    { upload },
    audit,
  );
  await controller.publish('problem-id', { _id: actorId });
  await controller.uploadTestcases(
    'problem-id',
    { _id: actorId },
    { buffer: Buffer.from('private') },
  );
  expect(audit.create.mock.calls).toEqual([
    [{ actorId, action: 'problem.publish', target: 'problem-id' }],
    [{ actorId, action: 'problem.testcases.upload', target: 'problem-id' }],
  ]);
});

test('contest publish records actor and target', async () => {
  const actorId = new Types.ObjectId();
  const audit = { create: jestApi.fn().mockResolvedValue({}) };
  const controller = new AdminContestsController(
    { publish: jestApi.fn().mockResolvedValue({ status: 'upcoming' }) },
    audit,
  );
  await controller.publish('SPRING26', { _id: actorId });
  expect(audit.create).toHaveBeenCalledWith({
    actorId,
    action: 'contest.publish',
    target: 'SPRING26',
  });
});
