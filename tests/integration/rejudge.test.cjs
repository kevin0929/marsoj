const { expect, jest: jestApi, test } = require('@jest/globals');
const { Types } = require('mongoose');
const {
  SubmissionsService,
} = require('../../apps/api/dist/submissions/submissions.service');

test('rejudge preserves prior result and original submission time', async () => {
  const submissionId = new Types.ObjectId();
  const actorId = new Types.ObjectId();
  const submittedAt = new Date('2026-01-01T10:00:00Z');
  const previous = {
    _id: submissionId,
    attemptId: 'old-attempt',
    status: 'wrong_answer',
    testcaseResults: [{ testcaseNumber: 1, status: 'wrong_answer' }],
    executionTimeMs: 12,
    memoryUsageKiB: 2048,
    judgedAt: new Date('2026-01-01T10:00:05Z'),
    submittedAt,
  };
  const findById = jestApi.fn().mockReturnValue({
    select: () => ({ lean: async () => previous }),
  });
  const findOneAndUpdate = jestApi.fn().mockResolvedValue({
    ...previous,
    status: 'pending',
  });
  const updateOne = jestApi.fn().mockResolvedValue({ acknowledged: true });
  const auditCreate = jestApi.fn().mockResolvedValue({});
  const enqueue = jestApi.fn().mockResolvedValue({});
  const service = new SubmissionsService(
    { findById, findOneAndUpdate },
    {},
    {},
    {},
    {},
    { enqueue },
    {},
    {},
    { updateOne },
    { create: auditCreate },
  );
  const result = await service.rejudge(String(submissionId), actorId);
  expect(result).toMatchObject({ id: String(submissionId), status: 'pending' });
  expect(result.attemptId).not.toBe(previous.attemptId);
  expect(updateOne).toHaveBeenCalledWith(
    { submissionId, attemptId: previous.attemptId },
    {
      $setOnInsert: expect.objectContaining({
        status: 'wrong_answer',
        testcaseResults: previous.testcaseResults,
        judgedAt: previous.judgedAt,
      }),
    },
    { upsert: true },
  );
  const update = findOneAndUpdate.mock.calls[0];
  expect(update[0]).toMatchObject({
    _id: submissionId,
    attemptId: previous.attemptId,
    status: 'wrong_answer',
  });
  expect(update[1].$set).toMatchObject({
    status: 'pending',
    testcaseResults: [],
  });
  expect(update[1].$set).not.toHaveProperty('submittedAt');
  expect(enqueue).toHaveBeenCalledWith({
    type: 'submission',
    resourceId: String(submissionId),
    attemptId: result.attemptId,
  });
  expect(auditCreate).toHaveBeenCalledWith({
    actorId,
    action: 'submission.rejudge',
    target: String(submissionId),
    details: { previousAttemptId: previous.attemptId },
  });
});

test('rejudge rejects an unfinished submission', async () => {
  const findById = jestApi.fn().mockReturnValue({
    select: () => ({ lean: async () => ({ status: 'judging' }) }),
  });
  const updateOne = jestApi.fn();
  const service = new SubmissionsService(
    { findById },
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    { updateOne },
    {},
  );
  await expect(
    service.rejudge(String(new Types.ObjectId()), new Types.ObjectId()),
  ).rejects.toThrow('提交尚未完成評測');
  expect(updateOne).not.toHaveBeenCalled();
});

test('submission detail scopes lookup to the authenticated user', async () => {
  const submissionId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const lean = jestApi.fn().mockResolvedValue(null);
  const populate = jestApi.fn().mockReturnValue({ lean });
  const select = jestApi.fn().mockReturnValue({ populate });
  const findOne = jestApi.fn().mockReturnValue({ select });
  const service = new SubmissionsService(
    { findOne },
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    {},
  );
  await expect(
    service.getOwnedSubmission(String(submissionId), userId),
  ).rejects.toThrow('Submission not found.');
  expect(findOne).toHaveBeenCalledWith({ _id: String(submissionId), userId });
  expect(select).toHaveBeenCalledWith('+sourceCode -attemptId');
  await expect(service.getSubmission(String(submissionId))).rejects.toThrow(
    'Submission not found.',
  );
  expect(findOne).toHaveBeenLastCalledWith({ _id: String(submissionId) });
});
