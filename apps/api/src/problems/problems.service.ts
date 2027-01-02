import { createHash } from 'node:crypto';
import { findJudgeLimitViolation } from '@marsoj/validation';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { mongo, type Model, type Types } from 'mongoose';
import {
  CheckerType,
  Problem,
  ProblemDifficulty,
  ProblemStatus,
  ProblemVersion,
  type SampleTestcase,
} from './problem.schema';

export interface ProblemInput {
  problemCode: string;
  curriculumPriority?: number;
  title: string;
  description: string;
  inputDescription: string;
  outputDescription: string;
  constraints?: string;
  samples?: SampleTestcase[];
  notes?: string;
  tags?: string[];
  difficulty: ProblemDifficulty;
  timeLimitMs: number;
  memoryLimitKiB: number;
  allowedLanguages?: string[];
  checkerType?: CheckerType;
}

const summaryFields =
  'problemCode curriculumPriority title tags difficulty timeLimitMs memoryLimitKiB status updatedAt';
const publicFields =
  'problemCode curriculumPriority title description inputDescription outputDescription constraints samples notes tags difficulty timeLimitMs memoryLimitKiB allowedLanguages checkerType status currentVersionId createdAt updatedAt';

@Injectable()
export class ProblemsService {
  constructor(
    @InjectModel(Problem.name) private readonly problems: Model<Problem>,
    @InjectModel(ProblemVersion.name)
    private readonly versions: Model<ProblemVersion>,
  ) {}

  async list(query: {
    page: number;
    pageSize: number;
    q?: string;
    tag?: string;
    difficulty?: ProblemDifficulty;
  }) {
    const filter: Record<string, unknown> = { status: ProblemStatus.Published };
    if (query.q?.trim()) {
      const escaped = query.q
        .trim()
        .slice(0, 100)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { problemCode: { $regex: escaped, $options: 'i' } },
        { title: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (query.tag) filter.tags = query.tag.trim().slice(0, 64);
    if (query.difficulty) filter.difficulty = query.difficulty;

    const [items, total] = await Promise.all([
      this.problems
        .find(filter)
        .select(summaryFields)
        .sort({ curriculumPriority: -1, problemCode: 1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      this.problems.countDocuments(filter),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, total };
  }

  async getPublic(id: string) {
    const problem = await this.problems
      .findOne({
        status: ProblemStatus.Published,
        $or: [
          { problemCode: id.toUpperCase() },
          ...(mongo.ObjectId.isValid(id) ? [{ _id: id }] : []),
        ],
      })
      .select(publicFields)
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');
    return problem;
  }

  async listAdmin() {
    return this.problems
      .find()
      .select(summaryFields)
      .sort({ updatedAt: -1 })
      .lean();
  }

  async getAdmin(id: string) {
    const problem = await this.problems
      .findById(id)
      .select(`${publicFields} +draftContent`)
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');
    return problem;
  }

  async create(input: ProblemInput, actorId: Types.ObjectId) {
    try {
      const problem = await this.problems.create({
        ...this.normalize(input),
        status: ProblemStatus.Draft,
        createdBy: actorId,
      });
      return this.getAdmin(problem.id);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Problem ID already exists.');
      }
      throw error;
    }
  }

  async update(id: string, input: Partial<ProblemInput>) {
    const update = this.normalizePartial(input);
    const existing = await this.problems
      .findById(id)
      .select('+draftContent')
      .lean();
    if (!existing) throw new NotFoundException('Problem not found.');
    if (existing.status === ProblemStatus.Published) {
      const base = existing.draftContent ?? {
        problemCode: existing.problemCode,
        curriculumPriority: existing.curriculumPriority,
        title: existing.title,
        description: existing.description,
        inputDescription: existing.inputDescription,
        outputDescription: existing.outputDescription,
        constraints: existing.constraints,
        samples: existing.samples,
        notes: existing.notes,
        tags: existing.tags,
        difficulty: existing.difficulty,
        timeLimitMs: existing.timeLimitMs,
        memoryLimitKiB: existing.memoryLimitKiB,
        allowedLanguages: existing.allowedLanguages,
        checkerType: existing.checkerType,
      };
      await this.problems.updateOne(
        { _id: id },
        { $set: { draftContent: { ...base, ...update } } },
      );
      return this.getAdmin(id);
    }
    try {
      const problem = await this.problems
        .findByIdAndUpdate(
          id,
          { $set: update },
          { new: true, runValidators: true },
        )
        .select(publicFields)
        .lean();
      if (!problem) throw new NotFoundException('Problem not found.');
      return problem;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Problem ID already exists.');
      }
      throw error;
    }
  }

  async setStatus(id: string, status: ProblemStatus) {
    if (status === ProblemStatus.Published) return this.publish(id);
    const problem = await this.problems
      .findByIdAndUpdate(
        id,
        { $set: { status } },
        { new: true, runValidators: true },
      )
      .select(publicFields)
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');
    return problem;
  }

  async publish(id: string) {
    const problem = await this.problems
      .findById(id)
      .select('+testcaseManifest +draftContent')
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');
    if (!problem.testcaseManifest?.length) {
      throw new ConflictException(
        'Upload a valid hidden testcase ZIP before publishing.',
      );
    }
    const content = {
      ...problem,
      ...problem.draftContent,
    } as unknown as ProblemInput;
    const normalized = this.normalize(content);
    const missingSections = [
      ['Description', normalized.description],
      ['Input', normalized.inputDescription],
      ['Output', normalized.outputDescription],
    ].filter(([, value]) => !value?.trim());
    if (missingSections.length) {
      throw new ConflictException(
        `發布前請填寫：${missingSections.map(([label]) => label).join('、')}。`,
      );
    }
    const violation = findJudgeLimitViolation(normalized);
    if (violation) throw new ConflictException(violation);
    const snapshot = {
      ...normalized,
      createdBy: problem.createdBy,
      testcaseManifest: problem.testcaseManifest,
    };
    const contentHash = createHash('sha256')
      .update(JSON.stringify(snapshot))
      .digest('hex');
    const latest = await this.versions
      .findOne({ problemId: problem._id })
      .sort({ version: -1 })
      .select('version')
      .lean();
    const version = (latest?.version ?? 0) + 1;

    try {
      const versionDoc = await this.versions.create({
        problemId: problem._id,
        version,
        snapshot,
        contentHash,
      });
      const published = await this.problems
        .findByIdAndUpdate(
          id,
          {
            $set: {
              ...normalized,
              status: ProblemStatus.Published,
              currentVersionId: versionDoc._id,
            },
            $unset: { draftContent: 1 },
          },
          { new: true },
        )
        .select(publicFields)
        .lean();
      if (!published) throw new NotFoundException('Problem not found.');
      return { ...published, publishedVersion: version };
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException(
          'Problem version changed concurrently; publish again.',
        );
      }
      throw error;
    }
  }

  async versionsFor(id: string) {
    await this.getAdmin(id);
    return this.versions.find({ problemId: id }).sort({ version: -1 }).lean();
  }

  private normalize(input: ProblemInput) {
    return {
      curriculumPriority: input.curriculumPriority ?? 0,
      problemCode: input.problemCode.trim().toUpperCase(),
      title: input.title.trim(),
      description: input.description,
      inputDescription: input.inputDescription,
      outputDescription: input.outputDescription,
      constraints: input.constraints ?? '',
      samples: input.samples ?? [],
      notes: input.notes,
      tags: [
        ...new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean)),
      ],
      difficulty: input.difficulty,
      timeLimitMs: input.timeLimitMs,
      memoryLimitKiB: input.memoryLimitKiB,
      allowedLanguages: input.allowedLanguages ?? [
        'c',
        'cpp',
        'python',
        'java',
      ],
      checkerType: input.checkerType ?? CheckerType.Token,
    };
  }

  private normalizePartial(input: Partial<ProblemInput>) {
    const output: Record<string, unknown> = {};
    if (input.problemCode !== undefined)
      output.problemCode = input.problemCode.trim().toUpperCase();
    if (input.title !== undefined) output.title = input.title.trim();
    if (input.constraints !== undefined)
      output.constraints = input.constraints ?? '';
    for (const key of [
      'curriculumPriority',
      'description',
      'inputDescription',
      'outputDescription',
      'samples',
      'notes',
      'difficulty',
      'timeLimitMs',
      'memoryLimitKiB',
      'allowedLanguages',
      'checkerType',
    ] as const) {
      if (input[key] !== undefined) output[key] = input[key];
    }
    if (input.tags !== undefined)
      output.tags = [
        ...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean)),
      ];
    return output;
  }
}
