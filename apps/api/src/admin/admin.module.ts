import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../users/user.schema';
import { AdminUsersController } from './admin-users.controller';
import { AuditLog, AuditLogSchema } from './audit-log.schema';
import { AdminAuditController } from './admin-audit.controller';
import { AdminSystemController } from './admin-system.controller';
import { Submission, SubmissionSchema } from '../submissions/submission.schema';
import { JudgeQueueService } from '../judge/judge-queue.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
      { name: Submission.name, schema: SubmissionSchema },
    ]),
    AuthModule,
  ],
  controllers: [
    AdminUsersController,
    AdminAuditController,
    AdminSystemController,
  ],
  providers: [JudgeQueueService],
})
export class AdminModule {}
