const { afterAll, beforeAll, expect, test } = require('@jest/globals');
const { fetch } = globalThis;
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { getConnectionToken, getModelToken } = require('@nestjs/mongoose');
const passport = require('passport');
const { RolesGuard } = require('../../apps/api/dist/auth/roles.guard');
const {
  JudgeQueueService,
} = require('../../apps/api/dist/judge/judge-queue.service');
const {
  AdminSystemController,
} = require('../../apps/api/dist/admin/admin-system.controller');

class HeaderStrategy extends passport.Strategy {
  authenticate(request) {
    const role = request.headers['x-test-role'];
    if (!role) return this.fail(401);
    return this.success({ role });
  }
}

class AdminOnlyTestModule {}
Module({
  controllers: [AdminSystemController],
  providers: [
    RolesGuard,
    { provide: getConnectionToken(), useValue: { readyState: 1 } },
    {
      provide: getModelToken('Submission'),
      useValue: { countDocuments: async () => 0 },
    },
    {
      provide: JudgeQueueService,
      useValue: {
        counts: async () => ({ waiting: 0, active: 0, failed: 0, delayed: 0 }),
        workerOnline: async () => false,
      },
    },
  ],
})(AdminOnlyTestModule);

let app;
beforeAll(async () => {
  passport.use('access-token', new HeaderStrategy());
  app = await NestFactory.create(AdminOnlyTestModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  await app.listen(0, '127.0.0.1');
});
afterAll(async () => {
  await app?.close();
  passport.unuse('access-token');
});

test('user role cannot access admin system endpoint', async () => {
  const response = await fetch(
    `${await app.getUrl()}/api/v1/admin/system/overview`,
    {
      headers: { 'x-test-role': 'user' },
    },
  );
  expect(response.status).toBe(403);
});

test('admin role can access admin system endpoint', async () => {
  const response = await fetch(
    `${await app.getUrl()}/api/v1/admin/system/overview`,
    {
      headers: { 'x-test-role': 'admin' },
    },
  );
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    mongo: 'connected',
    pendingSubmissions: 0,
  });
});
