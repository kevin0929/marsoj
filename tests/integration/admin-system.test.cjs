const { expect, jest: jestApi, test } = require('@jest/globals');
const {
  AdminSystemController,
} = require('../../apps/api/dist/admin/admin-system.controller');

test('admin overview reports queue failure without exposing a connection error', async () => {
  const countDocuments = jestApi
    .fn()
    .mockResolvedValueOnce(2)
    .mockResolvedValueOnce(1);
  const queueError = new Error('redis://user:secret@localhost:6379');
  const controller = new AdminSystemController(
    { readyState: 1 },
    { countDocuments },
    {
      counts: jestApi.fn().mockRejectedValue(queueError),
      workerOnline: jestApi.fn().mockRejectedValue(queueError),
    },
  );
  const result = await controller.overview();
  expect(result).toEqual({
    mongo: 'connected',
    pendingSubmissions: 2,
    judgingSubmissions: 1,
    queue: {
      available: false,
      waiting: null,
      active: null,
      failed: null,
      delayed: null,
    },
    workerOnline: null,
  });
  expect(JSON.stringify(result)).not.toContain('secret');
});
