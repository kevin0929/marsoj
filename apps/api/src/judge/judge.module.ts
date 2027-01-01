import { Module } from '@nestjs/common';
import { JudgeQueueService } from './judge-queue.service';

@Module({
  providers: [JudgeQueueService],
  exports: [JudgeQueueService],
})
export class JudgeModule {}
