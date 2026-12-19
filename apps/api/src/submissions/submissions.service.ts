import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { JudgeJobData, SubmissionStatus } from '@marsoj/shared-types';
import { Model, Types } from 'mongoose';
import { LanguageKey } from '../languages/language.schema';
import { LanguagesService } from '../languages/languages.service';
import {
  Problem,
  ProblemStatus,
  ProblemVersion,
} from '../problems/problem.schema';
import { JudgeQueueService } from '../judge/judge-queue.service';
import {
  Contest,
  ContestParticipant,
  ContestStatus,
} from '../contests/contest.schema';
import {
  CodeRun,
  Submission,
  SubmissionStatusValues as Status,
} from './submission.schema';
import { EvaluationAttempt } from './evaluation-attempt.schema';
import { AuditLog } from '../admin/audit-log.schema';

const SOURCE_MAX_BYTES = 65_536;
const COMPLETED_STATUSES: SubmissionStatus[] = [
  Status.Accepted,
  Status.WrongAnswer,
  Status.TimeLimitExceeded,
  Status.MemoryLimitExceeded,
  Status.RuntimeError,
  Status.CompilationError,
  Status.OutputLimitExceeded,
];

@Injectable()
export class SubmissionsService implements OnModuleInit, OnModuleDestroy {
  private dispatchTimer?: NodeJS.Timeout;
  private dispatchRunning = false;

  constructor(
    @InjectModel(Submission.name)
    private readonly submissions: Model<Submission>,
    @InjectModel(CodeRun.name) private readonly runs: Model<CodeRun>,
    @InjectModel(Problem.name) private readonly problems: Model<Problem>,
    @InjectModel(ProblemVersion.name)
    private readonly problemVersions: Model<ProblemVersion>,
    private readonly languages: LanguagesService,
    private readonly queue: JudgeQueueService,
    @InjectModel(Contest.name) private readonly contests: Model<Contest>,
    @InjectModel(ContestParticipant.name)
    private readonly participants: Model<ContestParticipant>,
    @InjectModel(EvaluationAttempt.name)
    private readonly attempts: Model<EvaluationAttempt>,
    @InjectModel(AuditLog.name)
    private readonly audit: Model<AuditLog>,
  ) {}

  onModuleInit() {
    this.dispatchTimer = setInterval(() => void this.dispatchPending(), 5000);
    this.dispatchTimer.unref();
    void this.dispatchPending();
  }

  onModuleDestroy() {
    if (this.dispatchTimer) clearInterval(this.dispatchTimer);
  }

  async submit(
    userId: Types.ObjectId,
    input: {
      problemCode: string;
      language: LanguageKey;
      sourceCode: string;
      contestCode?: string;
    },
  ) {
    this.validateSource(input.sourceCode);
    const submittedAt = new Date();
    const contest = input.contestCode
      ? await this.contests.findOne({
          contestCode: input.contestCode.toUpperCase(),
          status: { $in: [ContestStatus.Upcoming, ContestStatus.Running] },
          startAt: { $lte: submittedAt },
          endAt: { $gt: submittedAt },
        })
      : null;
    if (input.contestCode && !contest)
      throw new ConflictException('競賽尚未開始或已結束。');
    if (contest) {
      const participant = await this.participants.exists({
        contestId: contest._id,
        userId,
      });
      if (!participant) throw new ConflictException('尚未取得競賽參賽資格。');
      if (
        contest.allowedLanguages.length &&
        !contest.allowedLanguages.includes(input.language)
      )
        throw new ConflictException('競賽不允許此語言。');
    }
    const [problem, language] = await Promise.all([
      this.problems.findOne({
        problemCode: input.problemCode.toUpperCase(),
        ...(contest ? {} : { status: ProblemStatus.Published }),
      }),
      this.languages.getEnabled(input.language),
    ]);
    if (!problem || (!contest && !problem.currentVersionId))
      throw new NotFoundException('Problem not found.');
    const contestProblem = contest?.problems.find(
      (item) => String(item.problemId) === String(problem._id),
    );
    if (contest && !contestProblem)
      throw new NotFoundException('競賽中沒有此題目。');
    const lockedVersion = contestProblem
      ? await this.problemVersions
          .findById(contestProblem.problemVersionId)
          .select('snapshot.allowedLanguages')
          .lean()
      : null;
    if (contestProblem && !lockedVersion)
      throw new ConflictException('競賽題目版本不存在。');
    const allowedLanguages =
      lockedVersion?.snapshot.allowedLanguages ?? problem.allowedLanguages;
    if (!allowedLanguages.includes(input.language)) {
      throw new ConflictException(
        'This language is not allowed for the problem.',
      );
    }
    if (!language.judge0Id)
      throw new ConflictException('Language is not configured for judging.');

    const attemptId = randomUUID();
    const submission = await this.submissions.create({
      userId,
      problemId: problem._id,
      problemVersionId:
        contestProblem?.problemVersionId ?? problem.currentVersionId,
      ...(contest ? { contestId: contest._id } : {}),
      languageKey: input.language,
      languageVersion: language.version,
      judge0LanguageId: language.judge0Id,
      sourceExtension: language.sourceExtension,
      sourceCode: input.sourceCode,
      status: Status.Pending,
      attemptId,
      submittedAt,
    });
    const job: JudgeJobData = {
      type: 'submission',
      resourceId: submission.id,
      attemptId,
    };
    await this.queue.enqueue(job).catch(() => undefined);
    return { id: submission.id, status: Status.Pending, submittedAt };
  }

  async list(
    userId: Types.ObjectId,
    query: {
      page: number;
      pageSize: number;
      status?: SubmissionStatus;
      language?: LanguageKey;
      problemCode?: string;
    },
  ) {
    const filter: {
      userId: Types.ObjectId;
      status?: SubmissionStatus;
      languageKey?: LanguageKey;
      problemId?: Types.ObjectId;
    } = { userId };
    if (query.status) filter.status = query.status;
    if (query.language) filter.languageKey = query.language;
    if (query.problemCode) {
      const problem = await this.problems
        .findOne({ problemCode: query.problemCode.toUpperCase() })
        .select('_id')
        .lean();
      if (!problem)
        return {
          items: [],
          page: query.page,
          pageSize: query.pageSize,
          total: 0,
        };
      filter.problemId = problem._id;
    }
    const [items, total] = await Promise.all([
      this.submissions
        .find(filter)
        .select('-sourceCode -attemptId')
        .populate('problemId', 'problemCode title')
        .sort({ submittedAt: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      this.submissions.countDocuments(filter),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, total };
  }

  async rejudge(id: string, actorId: Types.ObjectId) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Submission not found.');
    const previous = await this.submissions
      .findById(id)
      .select('+attemptId')
      .lean();
    if (!previous) throw new NotFoundException('Submission not found.');
    if (
      previous.status === Status.Pending ||
      previous.status === Status.Judging
    )
      throw new ConflictException('提交尚未完成評測。');
    await this.attempts.updateOne(
      { submissionId: previous._id, attemptId: previous.attemptId },
      {
        $setOnInsert: {
          submissionId: previous._id,
          attemptId: previous.attemptId,
          status: previous.status,
          testcaseResults: previous.testcaseResults,
          executionTimeMs: previous.executionTimeMs,
          memoryUsageKiB: previous.memoryUsageKiB,
          judgedAt: previous.judgedAt,
        },
      },
      { upsert: true },
    );
    const attemptId = randomUUID();
    const updated = await this.submissions.findOneAndUpdate(
      {
        _id: previous._id,
        attemptId: previous.attemptId,
        status: previous.status,
      },
      {
        $set: { attemptId, status: Status.Pending, testcaseResults: [] },
        $unset: { judgedAt: '', executionTimeMs: '', memoryUsageKiB: '' },
      },
      { new: true },
    );
    if (!updated) throw new ConflictException('提交狀態已變更，請重新載入。');
    await this.audit.create({
      actorId,
      action: 'submission.rejudge',
      target: id,
      details: { previousAttemptId: previous.attemptId },
    });
    await this.queue
      .enqueue({ type: 'submission', resourceId: id, attemptId })
      .catch(() => undefined);
    return { id, status: Status.Pending, attemptId };
  }

  async listAll(query: {
    page: number;
    pageSize: number;
    status?: SubmissionStatus;
    language?: LanguageKey;
    problemCode?: string;
  }) {
    const filter: {
      status?: SubmissionStatus;
      languageKey?: LanguageKey;
      problemId?: Types.ObjectId;
    } = {};
    if (query.status) filter.status = query.status;
    if (query.language) filter.languageKey = query.language;
    if (query.problemCode) {
      const problem = await this.problems
        .findOne({ problemCode: query.problemCode.toUpperCase() })
        .select('_id')
        .lean();
      if (!problem)
        return {
          items: [],
          page: query.page,
          pageSize: query.pageSize,
          total: 0,
        };
      filter.problemId = problem._id;
    }
    const [items, total] = await Promise.all([
      this.submissions
        .find(filter)
        .select('-sourceCode -attemptId -judge0LanguageId')
        .populate('problemId', 'problemCode title')
        .populate('userId', 'username displayName')
        .sort({ submittedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      this.submissions.countDocuments(filter),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, total };
  }

  async getOwnedSubmission(id: string, userId: Types.ObjectId) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Submission not found.');
    const submission = await this.submissions
      .findOne({ _id: id, userId })
      .select('+sourceCode -attemptId')
      .populate('problemId', 'problemCode title')
      .lean();
    if (!submission) throw new NotFoundException('Submission not found.');
    return submission;
  }

  async getOwnedRun(id: string, userId: Types.ObjectId) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Run not found.');
    const run = await this.runs
      .findOne({ _id: id, userId })
      .select('+sourceCode +stdin -attemptId')
      .lean();
    if (!run) throw new NotFoundException('Run not found.');
    return run;
  }

  async stats(problemCode: string) {
    const problem = await this.problems
      .findOne({
        problemCode: problemCode.toUpperCase(),
        status: ProblemStatus.Published,
      })
      .select('_id')
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');
    const filter = {
      problemId: problem._id,
      status: { $in: COMPLETED_STATUSES },
    };
    const [totalSubmissions, acceptedSubmissions, solvedUserIds] =
      await Promise.all([
        this.submissions.countDocuments(filter),
        this.submissions.countDocuments({
          problemId: problem._id,
          status: Status.Accepted,
        }),
        this.submissions.distinct('userId', {
          problemId: problem._id,
          status: Status.Accepted,
        }),
      ]);
    return {
      totalSubmissions,
      acceptedSubmissions,
      solvedUsers: solvedUserIds.length,
      acceptanceRate: totalSubmissions
        ? acceptedSubmissions / totalSubmissions
        : null,
    };
  }

  private validateSource(sourceCode: string) {
    if (Buffer.byteLength(sourceCode, 'utf8') > SOURCE_MAX_BYTES) {
      throw new ConflictException('Source code exceeds 64 KiB.');
    }
  }

  private async dispatchPending() {
    if (this.dispatchRunning) return;
    this.dispatchRunning = true;
    try {
      const [submissions, runs] = await Promise.all([
        this.submissions
          .find({ status: Status.Pending })
          .sort({ submittedAt: 1 })
          .limit(100)
          .select('_id attemptId')
          .lean(),
        this.runs
          .find({ status: Status.Pending })
          .sort({ createdAt: 1 })
          .limit(100)
          .select('_id attemptId')
          .lean(),
      ]);
      const jobs: JudgeJobData[] = [
        ...submissions.map((item) => ({
          type: 'submission' as const,
          resourceId: item._id.toString(),
          attemptId: item.attemptId,
        })),
        ...runs.map((item) => ({
          type: 'run' as const,
          resourceId: item._id.toString(),
          attemptId: item.attemptId,
        })),
      ];
      await Promise.all(
        jobs.map((job) => this.queue.enqueue(job).catch(() => undefined)),
      );
    } catch {
      // Persistent Pending records are retried by the next scan.
    } finally {
      this.dispatchRunning = false;
    }
  }
}
