const { expect, test } = require('@jest/globals');
const {
  RequestThrottlerGuard,
  loginTracker,
} = require('../../apps/api/dist/config/request-throttler.guard');

test('only a verified token gets its own request quota', async () => {
  const guard = Object.assign(Object.create(RequestThrottlerGuard.prototype), {
    auth: {
      verifyAccessSubject: async (token) =>
        token === 'valid' ? 'user-1' : null,
    },
  });
  const tracker = (authorization) =>
    guard.getTracker({ ip: '10.0.0.1', headers: { authorization } });
  await expect(tracker('Bearer valid')).resolves.toBe('user:user-1');
  await expect(tracker('Bearer forged')).resolves.toBe('ip:10.0.0.1');
  await expect(tracker(undefined)).resolves.toBe('ip:10.0.0.1');
});

test('login attempts are counted per address and account', () => {
  const key = (username) =>
    loginTracker({ ip: '10.0.0.1', body: { username } });
  expect(key(' alice ')).toBe(key('alice'));
  expect(key('alice')).not.toBe(key('bob'));
  expect(loginTracker({ ip: '10.0.0.1' })).toBe('login:10.0.0.1:');
});
