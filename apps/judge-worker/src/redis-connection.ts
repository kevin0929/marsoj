import type { RedisOptions } from 'ioredis';

export function getRedisConnectionOptions(): RedisOptions {
  const port = Number(process.env.REDIS_PORT ?? 6379);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('REDIS_PORT must be a valid TCP port.');
  }
  return {
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };
}
