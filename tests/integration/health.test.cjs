const { fetch } = globalThis;
const {
  afterAll,
  beforeAll,
  describe,
  expect,
  test,
} = require('@jest/globals');
const { createOpenApiDocument } = require('../../apps/api/dist/app.js');
const { getApiPort } = require('../../apps/api/dist/config/listener.js');
const {
  HealthController,
} = require('../../apps/api/dist/health/health.controller.js');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { SwaggerModule } = require('@nestjs/swagger');

class HealthOnlyModule {}
Module({ controllers: [HealthController] })(HealthOnlyModule);

describe('Foundation API', () => {
  let app;

  beforeAll(async () => {
    app = await NestFactory.create(HealthOnlyModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    SwaggerModule.setup('docs', app, () => createOpenApiDocument(app), {
      useGlobalPrefix: true,
    });
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
  });

  test('registers a liveness controller that returns only the status', () => {
    expect(app.get(HealthController).getHealth()).toEqual({ status: 'ok' });
  });

  test('serves liveness and Swagger through the versioned HTTP routes', async () => {
    const baseUrl = await app.getUrl();
    const health = await fetch(`${baseUrl}/api/v1/health`);
    expect(health.status).toBe(200);
    await expect(health.json()).resolves.toEqual({ status: 'ok' });

    const openApi = await fetch(`${baseUrl}/api/v1/docs-json`);
    expect(openApi.status).toBe(200);
    const document = await openApi.json();
    expect(document.paths['/api/v1/health'].get.responses['200']).toBeDefined();

    const unversioned = await fetch(`${baseUrl}/health`);
    expect(unversioned.status).toBe(404);
  });

  test('describes liveness at the versioned path in the OpenAPI document', () => {
    const document = createOpenApiDocument(app);
    expect(document.paths['/api/v1/health'].get.responses['200']).toBeDefined();
    expect(document.paths['/health']).toBeUndefined();
  });
});

test.each(['', '0', '-1', '65536', '3000.5', '3e3', ' 3001 ', 'wrong'])(
  'rejects the invalid port %j',
  (value) => {
    expect(() => getApiPort(value)).toThrow(
      'API_PORT must be an integer between 1 and 65535.',
    );
  },
);

test('accepts a valid configured TCP port', () => {
  expect(getApiPort('3001')).toBe(3001);
});
