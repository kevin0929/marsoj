import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  ProblemVersion,
  ProblemVersionSchema,
} from '../problems/problem.schema';
import {
  Contest,
  ContestParticipant,
  ContestParticipantSchema,
  ContestSchema,
  ContestStandingRecord,
  ContestStandingRecordSchema,
} from './contest.schema';
import {
  AdminContestsController,
  ContestsController,
} from './contests.controller';
import { ContestsService } from './contests.service';
import { Submission, SubmissionSchema } from '../submissions/submission.schema';
import { AuditLog, AuditLogSchema } from '../admin/audit-log.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Contest.name, schema: ContestSchema },
      { name: ContestParticipant.name, schema: ContestParticipantSchema },
      { name: ContestStandingRecord.name, schema: ContestStandingRecordSchema },
      { name: ProblemVersion.name, schema: ProblemVersionSchema },
      { name: Submission.name, schema: SubmissionSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
    AuthModule,
  ],
  controllers: [ContestsController, AdminContestsController],
  providers: [ContestsService],
})
export class ContestsModule {}
