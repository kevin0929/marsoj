import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { getWebOrigins } from './config/web-origins';

export async function createApp({ openApi = false } = {}) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  // Next.js and the reverse proxy reach the API from loopback, or from the
  // container network when TRUST_PROXY says so.
  app.set(
    'trust proxy',
    (process.env.TRUST_PROXY || 'loopback').split(',').map((it) => it.trim()),
  );
  // Express defaults to 100 KB, below our own CSV and problem size limits.
  app.useBodyParser('json', { limit: '2mb' });
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: getWebOrigins(),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  if (openApi) {
    SwaggerModule.setup('docs', app, () => createOpenApiDocument(app), {
      useGlobalPrefix: true,
    });
  }

  return app;
}

export function createOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Mars Online Judge API')
    .setVersion('1')
    .build();
  return SwaggerModule.createDocument(app, config);
}
