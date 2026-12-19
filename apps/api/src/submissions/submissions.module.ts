import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { JudgeQueueService } from '../judge/judge-queue.service';
import { SubmissionEventsGateway } from '../judge/submission-events.gateway';
import { LanguagesModule } from '../languages/languages.module';
import { Language, LanguageSchema } from '../languages/language.schema';
import {
  Problem,
  ProblemSchema,
  ProblemVersion,
  ProblemVersionSchema,
} from '../problems/problem.schema';
import { ProblemsModule } from '../problems/problems.module';
import {
  CodeRun,
  CodeRunSchema,
  Submission,
  SubmissionSchema,
} from './submission.schema';
import {
  CodeRunsController,
  ProblemStatisticsController,
  SubmissionsController,
} from './submissions.controller';
import { SubmissionsService } from './submissions.service';
import {
  EvaluationAttempt,
  EvaluationAttemptSchema,
} from './evaluation-attempt.schema';
import { AdminSubmissionsController } from './submissions.controller';
import { AuditLog, AuditLogSchema } from '../admin/audit-log.schema';
import {
  Contest,
  ContestSchema,
  ContestParticipant,
  ContestParticipantSchema,
} from '../contests/contest.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Problem.name, schema: ProblemSchema },
      { name: ProblemVersion.name, schema: ProblemVersionSchema },
      { name: Language.name, schema: LanguageSchema },
      { name: Submission.name, schema: SubmissionSchema },
      { name: CodeRun.name, schema: CodeRunSchema },
      { name: Contest.name, schema: ContestSchema },
      { name: ContestParticipant.name, schema: ContestParticipantSchema },
      { name: EvaluationAttempt.name, schema: EvaluationAttemptSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
    AuthModule,
    LanguagesModule,
    ProblemsModule,
  ],
  controllers: [
    SubmissionsController,
    CodeRunsController,
    ProblemStatisticsController,
    AdminSubmissionsController,
  ],
  providers: [SubmissionsService, JudgeQueueService, SubmissionEventsGateway],
})
export class SubmissionsModule {}
