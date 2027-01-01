import { config } from 'dotenv';
import cookieParser from 'cookie-parser';
import { resolve } from 'node:path';
import { createApp } from './app';
import { getApiPort } from './config/listener';

config({ path: resolve(process.cwd(), '../../.env') });

async function bootstrap() {
  const port = getApiPort();
  const app = await createApp({
    openApi: process.env.NODE_ENV !== 'production',
  });
  app.use(cookieParser());
  await app.listen(port, process.env.API_HOST || '127.0.0.1');
}

void bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'API startup failed.');
  process.exitCode = 1;
});
