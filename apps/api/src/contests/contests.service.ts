import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { findJudgeLimitViolation } from '@marsoj/validation';
import { Model, Types } from 'mongoose';
import {
  Problem,
  ProblemStatus,
  ProblemVersion,
} from '../problems/problem.schema';
import { Submission } from '../submissions/submission.schema';
import { calculateIcpcStandings } from './icpc-scoring';
import {
  Contest,
  ContestParticipant,
  ContestProblem,
  ContestStatus,
  ContestType,
  ContestVisibility,
} from './contest.schema';

interface CreateContestInput {
  contestCode: string;
  title: string;
  description?: string;
  startAt: Date;
  endAt: Date;
  visibility?: ContestVisibility;
  problemCodes: string[];
  allowedLanguages?: string[];
  rules?: string;
  penaltyMinutes?: number;
}

type UpdateContestInput = Partial<Omit<CreateContestInput, 'contestCode'>>;

const visibleStatuses = [
  ContestStatus.Upcoming,
  ContestStatus.Running,
  ContestStatus.Ended,
  ContestStatus.Finalized,
];

export function effectiveContestStatus(
  status: ContestStatus,
  startAt: Date,
  endAt: Date,
  now: Date,
): ContestStatus {
  if (status !== ContestStatus.Upcoming && status !== ContestStatus.Running)
    return status;
  if (now >= endAt) return ContestStatus.Ended;
  if (now >= startAt) return ContestStatus.Running;
  return ContestStatus.Upcoming;
}

@Injectable()
export class ContestsService {
  constructor(
    @InjectModel(Contest.name) private readonly contests: Model<Contest>,
    @InjectModel(ContestParticipant.name)
    private readonly participants: Model<ContestParticipant>,
    @InjectModel(ProblemVersion.name)
    private readonly versions: Model<ProblemVersion>,
    @InjectModel(Submission.name)
    private readonly submissions: Model<Submission>,
    @InjectModel(Problem.name) private readonly problems: Model<Problem>,
  ) {}

  async create(actorId: Types.ObjectId, input: CreateContestInput) {
    if (input.startAt >= input.endAt)
      throw new BadRequestException('競賽結束時間必須晚於開始時間。');
    const problems = await this.lockProblems(input.problemCodes);
    await this.assertJudgeable(problems, input.allowedLanguages ?? []);

    try {
      const contest = await this.contests.create({
        contestCode: input.contestCode.toUpperCase(),
        title: input.title,
        description: input.description ?? '',
        startAt: input.startAt,
        endAt: input.endAt,
        type: ContestType.Icpc,
        visibility: input.visibility ?? ContestVisibility.Public,
        status: ContestStatus.Draft,
        problems,
        allowedLanguages: input.allowedLanguages ?? [],
        rules: input.rules ?? '',
        penaltyMinutes: input.penaltyMinutes ?? 20,
        createdBy: actorId,
      });
      return { id: String(contest._id), contestCode: contest.contestCode };
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new ConflictException('競賽編號已存在。');
      throw error;
    }
  }

  async update(contestCode: string, input: UpdateContestInput) {
    const contest = await this.contests
      .findOne({ contestCode: contestCode.toUpperCase() })
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    const now = new Date();
    const status = effectiveContestStatus(
      contest.status,
      contest.startAt,
      contest.endAt,
      now,
    );
    const running = status === ContestStatus.Running;
    if (
      !running &&
      status !== ContestStatus.Draft &&
      status !== ContestStatus.Upcoming
    )
      throw new ConflictException('已結束或已取消的競賽不能編輯。');
    if (
      running &&
      (input.startAt ||
        input.visibility ||
        input.problemCodes ||
        input.allowedLanguages ||
        input.penaltyMinutes != null)
    )
      throw new ConflictException(
        '競賽開始後只能修改名稱、說明、規則與結束時間。',
      );

    const startAt = input.startAt ?? contest.startAt;
    const endAt = input.endAt ?? contest.endAt;
    if (startAt >= endAt)
      throw new BadRequestException('競賽結束時間必須晚於開始時間。');
    if (running && endAt <= now)
      throw new BadRequestException('結束時間必須晚於現在。');
    if (status === ContestStatus.Upcoming && startAt <= now)
      throw new BadRequestException('開始時間必須晚於現在。');

    const problems = input.problemCodes
      ? await this.lockProblems(input.problemCodes)
      : contest.problems;
    const allowedLanguages = input.allowedLanguages ?? contest.allowedLanguages;
    if (status === ContestStatus.Upcoming && !problems.length)
      throw new BadRequestException('已發布的競賽至少需要一題。');
    if (!running) await this.assertJudgeable(problems, allowedLanguages);

    const updated = await this.contests.updateOne(
      {
        _id: contest._id,
        status: contest.status,
        updatedAt: contest.updatedAt,
      },
      {
        $set: {
          title: input.title ?? contest.title,
          description: input.description ?? contest.description,
          rules: input.rules ?? contest.rules,
          penaltyMinutes: input.penaltyMinutes ?? contest.penaltyMinutes,
          visibility: input.visibility ?? contest.visibility,
          startAt,
          endAt,
          problems,
          allowedLanguages,
        },
      },
    );
    if (!updated.matchedCount)
      throw new ConflictException('競賽已被修改，請重新載入。');
    return { id: String(contest._id), contestCode: contest.contestCode };
  }

  async cancel(contestCode: string) {
    const filter = { contestCode: contestCode.toUpperCase() };
    const cancelled = await this.contests.updateOne(
      {
        ...filter,
        $or: [
          { status: ContestStatus.Draft },
          {
            status: { $in: [ContestStatus.Upcoming, ContestStatus.Running] },
            endAt: { $gt: new Date() },
          },
        ],
      },
      { $set: { status: ContestStatus.Cancelled } },
    );
    if (cancelled.matchedCount) return { status: ContestStatus.Cancelled };
    if (!(await this.contests.exists(filter)))
      throw new NotFoundException('找不到競賽。');
    throw new ConflictException('已結束或已取消的競賽不能取消。');
  }

  // Locks each problem to its current version. Hidden problems are allowed, so
  // a contest can use problems that are not public yet.
  private async lockProblems(codes: string[]): Promise<ContestProblem[]> {
    const wanted = codes.map((code) => code.toUpperCase());
    if (new Set(wanted).size !== wanted.length)
      throw new BadRequestException('競賽題目不可重複。');
    const found = await this.problems
      .find({
        problemCode: { $in: wanted },
        status: { $in: [ProblemStatus.Published, ProblemStatus.Hidden] },
        currentVersionId: { $exists: true },
      })
      .select('_id problemCode currentVersionId')
      .lean();
    const byCode = new Map(found.map((item) => [item.problemCode, item]));
    const missing = wanted.filter(
      (code) => !byCode.get(code)?.currentVersionId,
    );
    if (missing.length)
      throw new BadRequestException(
        `題目不存在或尚未發布：${missing.join('、')}。`,
      );
    return wanted.map((code, index) => ({
      problemId: byCode.get(code)!._id,
      problemVersionId: byCode.get(code)!.currentVersionId!,
      label: String.fromCharCode(65 + index),
    }));
  }

  private async assertJudgeable(
    problems: ContestProblem[],
    allowedLanguages: string[],
  ) {
    if (!problems.length) return;
    const versions = await this.versions
      .find({ _id: { $in: problems.map((item) => item.problemVersionId) } })
      .select('_id snapshot')
      .lean();
    if (versions.length !== problems.length)
      throw new ConflictException('競賽題目版本不存在。');
    for (const { snapshot } of versions) {
      const violation = findJudgeLimitViolation(snapshot);
      if (violation)
        throw new BadRequestException(`${snapshot.problemCode}：${violation}`);
      if (
        allowedLanguages.length &&
        !snapshot.allowedLanguages.some((item) =>
          allowedLanguages.includes(item),
        )
      )
        throw new BadRequestException(
          `${snapshot.problemCode} 不支援競賽允許的任何語言。`,
        );
    }
  }

  async participation(contestCode: string, userId: Types.ObjectId) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        status: { $in: visibleStatuses },
      })
      .select('_id')
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    const participant = await this.participants.exists({
      contestId: contest._id,
      userId,
    });
    return { joined: Boolean(participant) };
  }

  async listPublic(page: number, pageSize: number) {
    const filter = {
      visibility: ContestVisibility.Public,
      status: { $in: visibleStatuses },
    };
    const [items, total] = await Promise.all([
      this.contests
        .find(filter)
        .select('contestCode title startAt endAt status visibility')
        .sort({ startAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.contests.countDocuments(filter),
    ]);
    const now = new Date();
    return {
      items: items.map((item) => ({
        ...item,
        status: effectiveContestStatus(
          item.status,
          item.startAt,
          item.endAt,
          now,
        ),
      })),
      page,
      pageSize,
      total,
    };
  }

  async listAdmin(page: number, pageSize: number) {
    const [items, total] = await Promise.all([
      this.contests
        .find()
        .select('contestCode title startAt endAt status visibility problems')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.contests.countDocuments(),
    ]);
    const now = new Date();
    return {
      items: items.map(({ problems, ...item }) => ({
        ...item,
        problemCount: problems.length,
        status: effectiveContestStatus(
          item.status,
          item.startAt,
          item.endAt,
          now,
        ),
      })),
      page,
      pageSize,
      total,
    };
  }

  async getAdmin(contestCode: string) {
    const contest = await this.contests
      .findOne({ contestCode: contestCode.toUpperCase() })
      .populate<{
        problems: Array<{
          label: string;
          problemId: { problemCode: string; title: string } | null;
        }>;
      }>('problems.problemId', 'problemCode title')
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    return {
      ...contest,
      problems: contest.problems.map(({ label, problemId }) => ({
        label,
        problemCode: problemId?.problemCode ?? null,
        title: problemId?.title ?? null,
      })),
      status: effectiveContestStatus(
        contest.status,
        contest.startAt,
        contest.endAt,
        new Date(),
      ),
      participantCount: await this.participants.countDocuments({
        contestId: contest._id,
      }),
    };
  }

  // A start time that has passed means "start now", so penalties count from the
  // moment participants can see the problems.
  async publish(contestCode: string) {
    const contest = await this.contests
      .findOne({ contestCode: contestCode.toUpperCase() })
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    if (contest.status !== ContestStatus.Draft)
      throw new ConflictException('只有草稿競賽可以發布。');
    if (!contest.problems.length)
      throw new ConflictException('請先加入題目再發布。');
    const now = new Date();
    if (contest.endAt <= now)
      throw new ConflictException('結束時間已過，請修改後再發布。');
    const startAt = contest.startAt > now ? contest.startAt : now;
    const published = await this.contests.updateOne(
      {
        _id: contest._id,
        status: ContestStatus.Draft,
        updatedAt: contest.updatedAt,
      },
      { $set: { status: ContestStatus.Upcoming, startAt } },
    );
    if (!published.matchedCount)
      throw new ConflictException('競賽已被修改，請重新載入。');
    return {
      id: String(contest._id),
      status: effectiveContestStatus(
        ContestStatus.Upcoming,
        startAt,
        contest.endAt,
        now,
      ),
      startAt,
    };
  }

  async joinPublic(contestCode: string, userId: Types.ObjectId) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        visibility: ContestVisibility.Public,
        status: { $in: [ContestStatus.Upcoming, ContestStatus.Running] },
        endAt: { $gt: new Date() },
      })
      .select('_id')
      .lean();
    if (!contest) throw new NotFoundException('找不到可加入的公開競賽。');
    try {
      await this.participants.updateOne(
        { contestId: contest._id, userId },
        { $setOnInsert: { contestId: contest._id, userId } },
        { upsert: true },
      );
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    return { contestId: String(contest._id), joined: true };
  }

  async standings(contestCode: string) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        visibility: ContestVisibility.Public,
        status: { $in: visibleStatuses },
      })
      .select('_id contestCode startAt endAt status penaltyMinutes problems')
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    if (new Date() < contest.startAt)
      throw new ConflictException('競賽尚未開始。');
    const [participants, submissions] = await Promise.all([
      this.participants
        .find({ contestId: contest._id })
        .select('userId')
        .populate<{
          userId: {
            _id: Types.ObjectId;
            username: string;
            displayName: string;
          } | null;
        }>('userId', 'username displayName')
        .lean(),
      this.submissions
        .find({ contestId: contest._id })
        .select('userId problemVersionId status submittedAt')
        .lean(),
    ]);
    const users = new Map(
      participants.flatMap(({ userId }) =>
        userId ? [[String(userId._id), userId] as const] : [],
      ),
    );
    return {
      contestCode: contest.contestCode,
      status: effectiveContestStatus(
        contest.status,
        contest.startAt,
        contest.endAt,
        new Date(),
      ),
      items: calculateIcpcStandings({
        contestId: String(contest._id),
        wrongPenaltyMinutes: contest.penaltyMinutes,
        startAt: contest.startAt,
        endAt: contest.endAt,
        participantIds: [...users.keys()],
        problemVersionIds: contest.problems.map((item) =>
          String(item.problemVersionId),
        ),
        submissions: submissions.map((item) => ({
          id: String(item._id),
          contestId: String(contest._id),
          userId: String(item.userId),
          problemVersionId: String(item.problemVersionId),
          status: item.status,
          submittedAt: item.submittedAt,
        })),
      }).map((standing) => ({
        ...standing,
        username: users.get(standing.userId)!.username,
        displayName: users.get(standing.userId)!.displayName,
      })),
    };
  }

  async problemsForParticipant(contestCode: string, userId: Types.ObjectId) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        status: { $in: visibleStatuses },
        startAt: { $lte: new Date() },
      })
      .select('_id problems allowedLanguages')
      .lean();
    if (!contest) throw new NotFoundException('找不到可瀏覽的競賽題目。');
    const participant = await this.participants.exists({
      contestId: contest._id,
      userId,
    });
    if (!participant) throw new NotFoundException('找不到可瀏覽的競賽題目。');
    const versions = await this.versions
      .find({
        _id: { $in: contest.problems.map((item) => item.problemVersionId) },
      })
      .select('_id snapshot')
      .lean();
    const byId = new Map(
      versions.map((version) => [String(version._id), version.snapshot]),
    );
    return contest.problems.map((item) => {
      const snapshot = byId.get(String(item.problemVersionId));
      if (!snapshot) throw new ConflictException('競賽題目版本不存在。');
      return {
        label: item.label,
        problemCode: snapshot.problemCode,
        title: snapshot.title,
        description: snapshot.description,
        inputDescription: snapshot.inputDescription,
        outputDescription: snapshot.outputDescription,
        constraints: snapshot.constraints,
        samples: snapshot.samples,
        notes: snapshot.notes,
        tags: snapshot.tags,
        difficulty: snapshot.difficulty,
        timeLimitMs: snapshot.timeLimitMs,
        memoryLimitKiB: snapshot.memoryLimitKiB,
        allowedLanguages: contest.allowedLanguages.length
          ? snapshot.allowedLanguages.filter((language) =>
              contest.allowedLanguages.includes(language),
            )
          : snapshot.allowedLanguages,
      };
    });
  }

  async getPublic(contestCode: string) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        visibility: ContestVisibility.Public,
        status: { $in: visibleStatuses },
      })
      .select(
        'contestCode title description startAt endAt status visibility rules penaltyMinutes allowedLanguages',
      )
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    return {
      ...contest,
      status: effectiveContestStatus(
        contest.status,
        contest.startAt,
        contest.endAt,
        new Date(),
      ),
    };
  }
}
