import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProblemVersion } from '../problems/problem.schema';
import { Submission } from '../submissions/submission.schema';
import { calculateIcpcStandings } from './icpc-scoring';
import {
  Contest,
  ContestParticipant,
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
  visibility: ContestVisibility;
  problemVersionIds: string[];
  allowedLanguages?: string[];
  rules?: string;
  penaltyMinutes?: number;
}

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
  ) {}

  async create(actorId: Types.ObjectId, input: CreateContestInput) {
    if (input.startAt >= input.endAt)
      throw new BadRequestException('競賽結束時間必須晚於開始時間。');
    if (
      new Set(input.problemVersionIds).size !== input.problemVersionIds.length
    )
      throw new BadRequestException('競賽題目版本不可重複。');
    if (input.problemVersionIds.some((id) => !Types.ObjectId.isValid(id)))
      throw new BadRequestException('題目版本 ID 格式錯誤。');

    const versions = await this.versions
      .find({ _id: { $in: input.problemVersionIds } })
      .select('_id problemId')
      .lean();
    if (versions.length !== input.problemVersionIds.length)
      throw new BadRequestException('部分題目版本不存在。');
    const byId = new Map(
      versions.map((version) => [String(version._id), version]),
    );
    const problemIds = input.problemVersionIds.map((id) =>
      String(byId.get(id)!.problemId),
    );
    if (new Set(problemIds).size !== problemIds.length)
      throw new BadRequestException('同一題目不可加入多個版本。');

    try {
      const contest = await this.contests.create({
        contestCode: input.contestCode.toUpperCase(),
        title: input.title,
        description: input.description ?? '',
        startAt: input.startAt,
        endAt: input.endAt,
        type: ContestType.Icpc,
        visibility: input.visibility,
        status: ContestStatus.Draft,
        problems: input.problemVersionIds.map((id, index) => ({
          problemId: byId.get(id)!.problemId,
          problemVersionId: byId.get(id)!._id,
          label: String.fromCharCode(65 + index),
        })),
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
    return { items, page, pageSize, total };
  }

  async getAdmin(contestCode: string) {
    const contest = await this.contests
      .findOne({ contestCode: contestCode.toUpperCase() })
      .lean();
    if (!contest) throw new NotFoundException('找不到競賽。');
    return contest;
  }

  async publish(contestCode: string) {
    const contest = await this.contests.findOneAndUpdate(
      {
        contestCode: contestCode.toUpperCase(),
        status: ContestStatus.Draft,
        startAt: { $gt: new Date() },
        'problems.0': { $exists: true },
      },
      { $set: { status: ContestStatus.Upcoming } },
      { new: true },
    );
    if (contest) return { id: String(contest._id), status: contest.status };
    const existing = await this.contests
      .findOne({ contestCode: contestCode.toUpperCase() })
      .select('_id')
      .lean();
    if (!existing) throw new NotFoundException('找不到競賽。');
    throw new ConflictException('只有包含題目、尚未開始的草稿競賽可以發布。');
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
        .lean(),
      this.submissions
        .find({ contestId: contest._id })
        .select('userId problemVersionId status submittedAt')
        .lean(),
    ]);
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
        participantIds: participants.map((item) => String(item.userId)),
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
      }),
    };
  }

  async problemsForParticipant(contestCode: string, userId: Types.ObjectId) {
    const contest = await this.contests
      .findOne({
        contestCode: contestCode.toUpperCase(),
        status: { $in: visibleStatuses },
        startAt: { $lte: new Date() },
      })
      .select('_id problems')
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
        allowedLanguages: snapshot.allowedLanguages,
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
