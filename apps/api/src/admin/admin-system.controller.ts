import { Controller, Get, UseGuards } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Connection, Model } from 'mongoose';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { JudgeQueueService } from '../judge/judge-queue.service';
import {
  Submission,
  SubmissionStatusValues,
} from '../submissions/submission.schema';
import { UserRole } from '../users/user.schema';

@ApiTags('admin/system')
@ApiBearerAuth()
@Controller('admin/system')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
export class AdminSystemController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Submission.name)
    private readonly submissions: Model<Submission>,
    private readonly queue: JudgeQueueService,
  ) {}

  @Get('overview')
  async overview() {
    const [pendingSubmissions, judgingSubmissions, queue, workerOnline] =
      await Promise.all([
        this.submissions.countDocuments({
          status: SubmissionStatusValues.Pending,
        }),
        this.submissions.countDocuments({
          status: SubmissionStatusValues.Judging,
        }),
        settleWithin(this.queue.counts(), 1500).then(
          (counts) => ({ available: true, ...counts }),
          () => ({
            available: false,
            waiting: null,
            active: null,
            failed: null,
            delayed: null,
          }),
        ),
        settleWithin(this.queue.workerOnline(), 1500).catch(() => null),
      ]);
    return {
      mongo: this.connection.readyState === 1 ? 'connected' : 'disconnected',
      pendingSubmissions,
      judgingSubmissions,
      queue,
      workerOnline,
    };
  }
}

async function settleWithin<T>(
  operation: Promise<T>,
  milliseconds: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Service timeout')),
          milliseconds,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
