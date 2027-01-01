const { expect, jest: jestApi, test } = require('@jest/globals');
const { Types } = require('mongoose');
const {
  JudgeQueueService,
} = require('../../apps/api/dist/judge/judge-queue.service');
const {
  SubmissionsService,
} = require('../../apps/api/dist/submissions/submissions.service');

const job = { type: 'submission', resourceId: 'abc', attemptId: 'one' };

function queueInState(state) {
  const queue = {
    getJobState: jestApi.fn().mockResolvedValue(state),
    add: jestApi.fn().mockResolvedValue({}),
  };
  // Skips the constructor, which would connect to Redis.
  const service = Object.assign(Object.create(JudgeQueueService.prototype), {
    queue,
  });
  return { queue, service };
}

test('recovery queues a lost job again and leaves a live one alone', async () => {
  const lost = queueInState('unknown');
  await expect(lost.service.recover(job)).resolves.toBe('queued');
  expect(lost.queue.add).toHaveBeenCalledWith('submission', job, {
    jobId: 'submission-abc-one',
  });

  const live = queueInState('active');
  await expect(live.service.recover(job)).resolves.toBe('queued');
  expect(live.queue.add).not.toHaveBeenCalled();

  const failed = queueInState('failed');
  await expect(failed.service.recover(job)).resolves.toBe('failed');
  expect(failed.queue.add).not.toHaveBeenCalled();
});

test('a submission stuck in judging ends as an internal error when its job failed', async () => {
  const stuck = { _id: new Types.ObjectId(), attemptId: 'one' };
  const model = (items) => {
    const chain = {
      sort: () => chain,
      limit: () => chain,
      select: () => chain,
      lean: async () => items,
    };
    return {
      find: jestApi.fn(() => chain),
      updateOne: jestApi.fn().mockResolvedValue({}),
    };
  };
  const submissions = model([stuck]);
  const recover = jestApi.fn().mockResolvedValue('failed');
  const service = new SubmissionsService(
    submissions,
    model([]),
    {},
    {},
    {},
    { recover },
    {},
    {},
    {},
    {},
  );
  await service.recoverUnfinished();

  const unfinished = { status: { $in: ['pending', 'judging'] } };
  expect(submissions.find).toHaveBeenCalledWith(unfinished);
  expect(submissions.updateOne).toHaveBeenCalledWith(
    { ...stuck, ...unfinished },
    { $set: { status: 'internal_error', judgedAt: expect.any(Date) } },
  );
});
