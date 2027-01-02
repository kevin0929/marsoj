import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export enum ProblemStatus {
  Draft = 'draft',
  Published = 'published',
  Hidden = 'hidden',
  Archived = 'archived',
}

export enum ProblemDifficulty {
  Easy = 'easy',
  Medium = 'medium',
  Hard = 'hard',
}

export enum CheckerType {
  Token = 'token',
  Exact = 'exact',
}

export interface SampleTestcase {
  input: string;
  output: string;
  explanation?: string;
}

@Schema({ _id: false })
export class ProblemSample {
  @Prop({ type: String, required: true, maxlength: 100_000 })
  declare input: string;

  @Prop({ type: String, required: true, maxlength: 100_000 })
  declare output: string;

  @Prop({ type: String, maxlength: 10_000 })
  declare explanation?: string;
}

export const ProblemSampleSchema = SchemaFactory.createForClass(ProblemSample);

@Schema({ collection: 'problems', timestamps: true })
export class Problem {
  @Prop({
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    unique: true,
    match: /^[A-Z0-9][A-Z0-9_-]{0,31}$/,
  })
  declare problemCode: string;

  @Prop({ type: Number, min: 0, default: 0 })
  declare curriculumPriority: number;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  declare title: string;

  @Prop({ type: String, default: '', maxlength: 100_000 })
  declare description: string;

  @Prop({ type: String, default: '', maxlength: 50_000 })
  declare inputDescription: string;

  @Prop({ type: String, default: '', maxlength: 50_000 })
  declare outputDescription: string;

  @Prop({ type: String, default: '', maxlength: 50_000 })
  declare constraints: string;

  @Prop({ type: [ProblemSampleSchema], default: [] })
  declare samples: ProblemSample[];

  @Prop({ type: String, maxlength: 50_000 })
  declare notes?: string;

  @Prop({ type: [String], default: [] })
  declare tags: string[];

  @Prop({ type: String, enum: ProblemDifficulty, required: true })
  declare difficulty: ProblemDifficulty;

  @Prop({ type: Number, required: true, min: 1, max: 60_000 })
  declare timeLimitMs: number;

  @Prop({ type: Number, required: true, min: 1, max: 2_097_152 })
  declare memoryLimitKiB: number;

  @Prop({ type: [String], default: ['c', 'cpp', 'python', 'java'] })
  declare allowedLanguages: string[];

  @Prop({ type: String, enum: CheckerType, default: CheckerType.Token })
  declare checkerType: CheckerType;

  @Prop({ type: String, enum: ProblemStatus, default: ProblemStatus.Draft })
  declare status: ProblemStatus;

  @Prop({ type: Types.ObjectId, ref: 'ProblemVersion' })
  declare currentVersionId?: Types.ObjectId;

  @Prop({ type: [Object], default: [], select: false })
  declare testcaseManifest: Array<{
    number: number;
    inputKey: string;
    outputKey: string;
  }>;

  @Prop({ type: Object, select: false })
  declare draftContent?: Record<string, unknown>;

  @Prop({ type: Types.ObjectId, required: true })
  declare createdBy: Types.ObjectId;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const ProblemSchema = SchemaFactory.createForClass(Problem);
ProblemSchema.index({ status: 1, problemCode: 1 });
ProblemSchema.index({ status: 1, title: 'text' });
ProblemSchema.index({ status: 1, curriculumPriority: -1, problemCode: 1 });
ProblemSchema.index({ status: 1, tags: 1, difficulty: 1 });

@Schema({
  collection: 'problem_versions',
  timestamps: { createdAt: true, updatedAt: false },
})
export class ProblemVersion {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  declare problemId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  declare version: number;

  @Prop({ type: Object, required: true })
  declare snapshot: Omit<
    Problem,
    'createdAt' | 'updatedAt' | 'currentVersionId'
  >;

  @Prop({ type: String, required: true, match: /^[a-f0-9]{64}$/ })
  declare contentHash: string;

  declare createdAt: Date;
}

export const ProblemVersionSchema =
  SchemaFactory.createForClass(ProblemVersion);
ProblemVersionSchema.index({ problemId: 1, version: 1 }, { unique: true });
