const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { URL } = require('node:url');
const {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} = require('@jest/globals');
const { env } = globalThis.process;
const requireApi = createRequire(
  require.resolve('../../apps/api/package.json'),
);

const { NestFactory } = requireApi('@nestjs/core');
const { getConnectionToken, getModelToken } = requireApi('@nestjs/mongoose');
const { verify } = requireApi('argon2');
const { getMongoUri } = require('../../apps/api/dist/config/mongodb');
const { SeedModule } = require('../../apps/api/dist/seed/seed.module');
const {
  seedAdministrator,
  validateSeedPassword,
} = require('../../apps/api/dist/seed/seed-admin');
const {
  User,
  UserRole,
  UserStatus,
} = require('../../apps/api/dist/users/user.schema');
const { AuthSession } = require('../../apps/api/dist/auth/auth-session.schema');

const testMongoUri = env.TEST_MONGODB_URI;
const describeMongo = testMongoUri ? describe : describe.skip;

function seedInput(username) {
  return { username, displayName: '初始管理員', password: randomUUID() };
}

function openSeedContext(uri) {
  return NestFactory.createApplicationContext(SeedModule.forRoot(uri), {
    logger: false,
    abortOnError: false,
  });
}

describeMongo('Initial administrator on MongoDB', () => {
  let context;
  let users;
  let testDatabaseUri;

  beforeEach(async () => {
    const uri = new URL(testMongoUri);
    if (!uri.searchParams.has('authSource')) {
      uri.searchParams.set('authSource', uri.pathname.slice(1) || 'admin');
    }
    uri.pathname = `/marsoj_seed_test_${randomUUID().replaceAll('-', '')}`;
    testDatabaseUri = uri.href;
    context = await openSeedContext(testDatabaseUri);
    users = context.get(getModelToken(User.name));
  }, 15_000);

  afterEach(async () => {
    if (context) {
      try {
        await context.get(getConnectionToken()).dropDatabase();
      } finally {
        await context.close();
        context = undefined;
      }
    }
  });

  test('stores Argon2id and preserves existing credentials across seed runs', async () => {
    const original = seedInput('first-admin');
    await expect(seedAdministrator(context, original)).resolves.toBe('created');
    await expect(
      seedAdministrator(context, seedInput(original.username)),
    ).resolves.toBe('already-seeded');

    const stored = await users.findOne({ username: original.username });
    expect(stored).toMatchObject({
      role: UserRole.Admin,
      status: UserStatus.Active,
    });
    expect(stored.passwordHash).toBeUndefined();
    expect(stored.initialAdmin).toBeUndefined();
    expect(stored.createdAt).toBeInstanceOf(Date);

    const credentials = await users
      .findById(stored._id)
      .select('+passwordHash');
    expect(credentials.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(
      verify(credentials.passwordHash, original.password),
    ).resolves.toBe(true);
  });

  test('creates just one admin when two connections seed different usernames', async () => {
    const secondContext = await openSeedContext(testDatabaseUri);
    try {
      const results = await Promise.all([
        seedAdministrator(context, seedInput('first-admin')),
        seedAdministrator(secondContext, seedInput('other-admin')),
      ]);
      expect(results.sort()).toEqual(['already-seeded', 'created']);
      await expect(
        users.countDocuments({ role: UserRole.Admin }),
      ).resolves.toBe(1);
    } finally {
      await secondContext.close();
    }
  });

  test('rejects a username collision without changing or promoting the existing account', async () => {
    const existing = await users.create({
      username: 'existing',
      displayName: '既有帳號',
      passwordHash: 'test-fixture-hash',
    });

    await expect(
      seedAdministrator(context, seedInput(existing.username)),
    ).resolves.toBe('username-taken');
    const stored = await users.findById(existing._id).select('+passwordHash');
    expect(stored).toMatchObject({
      role: UserRole.User,
      passwordHash: 'test-fixture-hash',
    });
    await expect(
      seedAdministrator(context, seedInput('available-admin')),
    ).resolves.toBe('created');
  });

  test('leaves a database with an existing administrator unchanged', async () => {
    await users.create({
      username: 'existing-admin',
      displayName: '既有管理員',
      passwordHash: 'test-fixture-hash',
      role: UserRole.Admin,
    });

    await expect(
      seedAdministrator(context, seedInput('another-admin')),
    ).resolves.toBe('already-seeded');
    await expect(users.countDocuments()).resolves.toBe(1);
  });

  test('builds the expiry, token hash, and user session indexes', async () => {
    await seedAdministrator(context, seedInput('first-admin'));
    const sessions = context.get(getModelToken(AuthSession.name));
    const indexes = await sessions.listIndexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { expiresAt: 1 },
          expireAfterSeconds: 0,
        }),
        expect.objectContaining({ key: { tokenHash: 1 }, unique: true }),
        expect.objectContaining({ key: { userId: 1 } }),
      ]),
    );
  });
});

test('validates seed credentials without trimming the password used for hashing', () => {
  expect(validateSeedPassword(' '.repeat(16))).not.toBe(true);
  expect(validateSeedPassword('短密碼')).not.toBe(true);
  expect(validateSeedPassword('密'.repeat(350))).not.toBe(true);
  expect(validateSeedPassword(` ${randomUUID()} `)).toBe(true);
});

test.each(['', 'mongodb://localhost:27017', 'http://localhost/marsoj'])(
  'requires a MongoDB URI with an explicit database name (%j)',
  (uri) => {
    expect(() => getMongoUri(uri)).toThrow(
      'MONGODB_URI must include the MongoDB database name.',
    );
  },
);
