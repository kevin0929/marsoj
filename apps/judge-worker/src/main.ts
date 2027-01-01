import { Worker } from 'bullmq';
import mongoose from 'mongoose';
import type { JudgeJobData } from '@marsoj/shared-types';
import { JudgeProcessor } from './processor';
import { getRedisConnectionOptions } from './redis-connection';

async function bootstrap() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error('MONGODB_URI is required.');
  const judgeUrl = process.env.JUDGE0_API_URL;
  if (!judgeUrl)
    throw new Error('JUDGE0_API_URL is required for the Judge Worker.');
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  const processor = new JudgeProcessor(mongoose.connection);
  const concurrency = Number(process.env.JUDGE_WORKER_CONCURRENCY ?? 2);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 32) {
    throw new Error('JUDGE_WORKER_CONCURRENCY must be between 1 and 32.');
  }
  const worker = new Worker<JudgeJobData>(
    'judge-jobs',
    (job) => processor.process(job.data),
    {
      connection: getRedisConnectionOptions(),
      concurrency,
      stalledInterval: 30_000,
    },
  );
  // Without a listener, a connection error would end the process.
  worker.on('error', (error) => {
    process.stderr.write(`Judge queue error: ${error.name}\n`);
  });
  worker.on('failed', (job, error) => {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    void processor.failAfterRetries(job.data).catch(() => undefined);
    process.stderr.write(
      `Judge job ${job.id ?? 'unknown'} failed after retries: ${error.name}\n`,
    );
  });
  await worker.waitUntilReady();
  await processor.heartbeat();
  const heartbeatTimer = setInterval(() => {
    void processor.heartbeat().catch(() => undefined);
  }, 5000);
  heartbeatTimer.unref();
  process.stdout.write(`Judge Worker ready with concurrency ${concurrency}.\n`);

  const shutdown = async () => {
    clearInterval(heartbeatTimer);
    await worker.close();
    await processor.close();
    await mongoose.disconnect();
  };
  process.once('SIGINT', () => void shutdown().finally(() => process.exit(0)));
  process.once('SIGTERM', () => void shutdown().finally(() => process.exit(0)));
}

void bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Judge Worker startup failed.'}\n`,
  );
  process.exitCode = 1;
});
