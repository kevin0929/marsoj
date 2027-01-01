import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { JudgeJobData } from '@marsoj/shared-types';
import { getRedisConnectionOptions } from './redis-connection';

@Injectable()
export class JudgeQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(JudgeQueueService.name);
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

  constructor() {
    const logError = (error: Error) =>
      this.logger.warn(`Redis connection error: ${error.name}`);
    this.queue.on('error', logError);
    this.heartbeatRedis.on('error', logError);
  }

  async enqueue(data: JudgeJobData) {
    await this.queue.add(data.type, data, { jobId: this.jobId(data) });
  }

  /**
   * Puts an unfinished evaluation back in the queue when Redis has no job for
   * it. Returns 'failed' when the queue has already given up on it.
   */
  async recover(data: JudgeJobData): Promise<'queued' | 'failed'> {
    const state = await this.queue.getJobState(this.jobId(data));
    if (state === 'failed') return 'failed';
    if (state === 'unknown') await this.enqueue(data);
    return 'queued';
  }

  private jobId(data: JudgeJobData) {
    return `${data.type}-${data.resourceId}-${data.attemptId}`;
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
