import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { JudgeJobData } from '@marsoj/shared-types';
import { getRedisConnectionOptions } from './redis-connection';

@Injectable()
export class JudgeQueueService implements OnModuleDestroy {
  private readonly heartbeatRedis = new Redis(getRedisConnectionOptions());
  private readonly queue = new Queue<JudgeJobData>('judge-jobs', {
    connection: getRedisConnectionOptions(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { age: 86_400, count: 1000 },
      removeOnFail: { age: 604_800, count: 5000 },
    },
  });

  async enqueue(data: JudgeJobData) {
    const jobId = `${data.type}-${data.resourceId}-${data.attemptId}`;
    await this.queue.add(data.type, data, { jobId });
  }

  async counts() {
    return this.queue.getJobCounts('waiting', 'active', 'failed', 'delayed');
  }

  async workerOnline() {
    return (
      (await this.heartbeatRedis.exists('mars:judge-worker:heartbeat')) === 1
    );
  }

  async onModuleDestroy() {
    await Promise.all([this.queue.close(), this.heartbeatRedis.quit()]);
  }
}
