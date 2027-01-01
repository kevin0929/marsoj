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
  private recoveryTimer?: NodeJS.Timeout;
  private recoveryRunning = false;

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
    this.recoveryTimer = setInterval(() => void this.recoverUnfinished(), 5000);
    this.recoveryTimer.unref();
    void this.recoverUnfinished();
  }

  onModuleDestroy() {
    if (this.recoveryTimer) clearInterval(this.recoveryTimer);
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
    // The record is saved, so the response must not wait for Redis.
    void this.queue.enqueue(job).catch(() => undefined);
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
      contestCode?: string;
    },
  ) {
    const history = await this.historyFilter(query);
    if (!history)
      return {
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
      };
    const filter = { ...history, userId };
    const [items, total] = await Promise.all([
      this.submissions
        .find(filter)
        .select('-sourceCode -attemptId')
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

  /**
   * Contest submissions belong to their contest, so a history without a
   * contest only covers practice unless the caller asks for everything.
   * Returns null when the problem or contest does not exist.
   */
  private async historyFilter(
    query: {
      status?: SubmissionStatus;
      language?: LanguageKey;
      problemCode?: string;
      contestCode?: string;
    },
    scope: 'practice' | 'all' = 'practice',
  ) {
    const [problem, contest] = await Promise.all([
      query.problemCode
        ? this.problems
            .findOne({ problemCode: query.problemCode.toUpperCase() })
            .select('_id')
            .lean()
        : undefined,
      query.contestCode
        ? this.contests
            .findOne({ contestCode: query.contestCode.toUpperCase() })
            .select('_id')
            .lean()
        : undefined,
    ]);
    if (problem === null || contest === null) return null;
    return {
      ...(query.status ? { status: query.status } : {}),
      ...(query.language ? { languageKey: query.language } : {}),
      ...(problem ? { problemId: problem._id } : {}),
      ...(contest
        ? { contestId: contest._id }
        : scope === 'practice'
          ? { contestId: null }
          : {}),
    };
  }

  async solvedProblemIds(userId: Types.ObjectId, problemIds: Types.ObjectId[]) {
    const ids = await this.submissions.distinct('problemId', {
      userId,
      status: Status.Accepted,
      problemId: { $in: problemIds },
    });
    return { problemIds: ids.map(String) };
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
    void this.queue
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
    contestCode?: string;
    scope?: 'practice' | 'all';
  }) {
    const filter = await this.historyFilter(query, query.scope);
    if (!filter)
      return {
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
      };
    const [items, total] = await Promise.all([
      this.submissions
        .find(filter)
        .select('-sourceCode -attemptId -judge0LanguageId')
        .populate('problemId', 'problemCode title')
        .populate('userId', 'username displayName')
        .populate('contestId', 'contestCode title')
        .sort({ submittedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      this.submissions.countDocuments(filter),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, total };
  }

  getOwnedSubmission(id: string, userId: Types.ObjectId) {
    return this.findSubmission(id, { userId });
  }

  getSubmission(id: string) {
    return this.findSubmission(id);
  }

  private async findSubmission(
    id: string,
    scope: { userId?: Types.ObjectId } = {},
  ) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Submission not found.');
    const submission = await this.submissions
      .findOne({ _id: id, ...scope })
      .select('+sourceCode -attemptId')
      .populate([
        { path: 'problemId', select: 'problemCode title' },
        { path: 'userId', select: 'username displayName' },
      ])
      .lean();
    if (!submission) throw new NotFoundException('Submission not found.');
    if (!submission.contestId) return submission;
    const contest = await this.contests
      .findById(submission.contestId)
      .select('contestCode title problems')
      .lean();
    if (!contest) return submission;
    return {
      ...submission,
      contest: {
        contestCode: contest.contestCode,
        title: contest.title,
        label: contest.problems.find((problem) =>
          problem.problemVersionId.equals(submission.problemVersionId),
        )?.label,
      },
    };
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
    // Counting contest submissions would reveal results while it is running.
    const practice = { problemId: problem._id, contestId: null };
    const accepted = { ...practice, status: Status.Accepted };
    const [totalSubmissions, acceptedSubmissions, solvedUserIds] =
      await Promise.all([
        this.submissions.countDocuments({
          ...practice,
          status: { $in: COMPLETED_STATUSES },
        }),
        this.submissions.countDocuments(accepted),
        this.submissions.distinct('userId', accepted),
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

  // MongoDB is the source of truth: every unfinished evaluation must have a live
  // job. This covers lost enqueues, lost Redis data and a crashed worker.
  private async recoverUnfinished() {
    if (this.recoveryRunning) return;
    this.recoveryRunning = true;
    try {
      const unfinished = {
        status: { $in: [Status.Pending, Status.Judging] },
      };
      const [submissions, runs] = await Promise.all([
        this.submissions
          .find(unfinished)
          .sort({ submittedAt: 1 })
          .limit(100)
          .select('_id attemptId')
          .lean(),
        this.runs
          .find(unfinished)
          .sort({ createdAt: 1 })
          .limit(100)
          .select('_id attemptId')
          .lean(),
      ]);
      const recover = async (
        type: JudgeJobData['type'],
        item: { _id: Types.ObjectId; attemptId: string },
      ) => {
        const state = await this.queue.recover({
          type,
          resourceId: item._id.toString(),
          attemptId: item.attemptId,
        });
        if (state !== 'failed') return;
        const filter = {
          _id: item._id,
          attemptId: item.attemptId,
          ...unfinished,
        };
        const update = {
          $set: { status: Status.InternalError, judgedAt: new Date() },
        };
        if (type === 'submission')
          await this.submissions.updateOne(filter, update);
        else await this.runs.updateOne(filter, update);
      };
      await Promise.allSettled([
        ...submissions.map((item) => recover('submission', item)),
        ...runs.map((item) => recover('run', item)),
      ]);
    } catch {
      // Unfinished records are checked again by the next scan.
    } finally {
      this.recoveryRunning = false;
    }
  }
}
