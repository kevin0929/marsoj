import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { SubmissionStatus } from '@marsoj/shared-types';
import { LanguageKey } from '../languages/language.schema';

export const SubmissionStatusValues = {
  Pending: 'pending',
  Judging: 'judging',
  Accepted: 'accepted',
  WrongAnswer: 'wrong_answer',
  TimeLimitExceeded: 'time_limit_exceeded',
  MemoryLimitExceeded: 'memory_limit_exceeded',
  RuntimeError: 'runtime_error',
  CompilationError: 'compilation_error',
  OutputLimitExceeded: 'output_limit_exceeded',
  InternalError: 'internal_error',
} as const satisfies Record<string, SubmissionStatus>;
const submissionStatusValues = Object.values(SubmissionStatusValues);

@Schema({ _id: false })
export class TestcaseResult {
  @Prop({ type: Number, required: true, min: 1 })
  declare testcaseNumber: number;

  @Prop({
    type: String,
    enum: [...submissionStatusValues, 'not_run'],
    required: true,
  })
  declare status: SubmissionStatus | 'not_run';

  @Prop({ type: Number, min: 0 })
  declare executionTimeMs?: number;

  @Prop({ type: Number, min: 0 })
  declare memoryUsageKiB?: number;
}

const TestcaseResultSchema = SchemaFactory.createForClass(TestcaseResult);

@Schema({ collection: 'submissions', timestamps: true })
export class Submission {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  declare userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Problem', required: true, index: true })
  declare problemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  declare problemVersionId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Contest', index: true })
  declare contestId?: Types.ObjectId;

  @Prop({ type: String, enum: LanguageKey, required: true })
  declare languageKey: LanguageKey;

  @Prop({ type: String, required: true })
  declare languageVersion: string;

  @Prop({ type: Number, required: true, select: false })
  declare judge0LanguageId: number;

  @Prop({ type: String, required: true })
  declare sourceExtension: string;

  @Prop({ type: String, required: true, select: false, maxlength: 65_536 })
  declare sourceCode: string;

  @Prop({
    type: String,
    enum: submissionStatusValues,
    required: true,
    index: true,
  })
  declare status: SubmissionStatus;

  @Prop({ type: String, required: true, index: true })
  declare attemptId: string;

  @Prop({ type: [TestcaseResultSchema], default: [] })
  declare testcaseResults: TestcaseResult[];

  @Prop({ type: Number, min: 0 })
  declare executionTimeMs?: number;

  @Prop({ type: Number, min: 0 })
  declare memoryUsageKiB?: number;

  @Prop({ type: Date, required: true, index: true })
  declare submittedAt: Date;

  @Prop({ type: Date })
  declare judgedAt?: Date;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const SubmissionSchema = SchemaFactory.createForClass(Submission);
SubmissionSchema.index({ userId: 1, submittedAt: -1 });
SubmissionSchema.index({ userId: 1, status: 1, problemId: 1 });
SubmissionSchema.index({ problemId: 1, status: 1, submittedAt: -1 });
SubmissionSchema.index({ contestId: 1, submittedAt: 1, _id: 1 });
SubmissionSchema.index({ status: 1, submittedAt: 1 });

@Schema({ collection: 'code_runs', timestamps: true })
export class CodeRun {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  declare userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  declare problemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  declare problemVersionId: Types.ObjectId;

  @Prop({ type: String, enum: LanguageKey, required: true })
  declare languageKey: LanguageKey;

  @Prop({ type: String, required: true })
  declare languageVersion: string;

  @Prop({ type: Number, required: true, select: false })
  declare judge0LanguageId: number;

  @Prop({ type: String, required: true })
  declare sourceExtension: string;

  @Prop({ type: String, required: true, select: false, maxlength: 65_536 })
  declare sourceCode: string;

  @Prop({ type: String, required: true, select: false, maxlength: 65_536 })
  declare stdin: string;

  @Prop({
    type: String,
    enum: submissionStatusValues,
    required: true,
    index: true,
  })
  declare status: SubmissionStatus;

  @Prop({ type: String, required: true, index: true })
  declare attemptId: string;

  @Prop({ type: String, maxlength: 65_536 })
  declare stdout?: string;

  @Prop({ type: String, maxlength: 65_536 })
  declare stderr?: string;

  @Prop({ type: Number, min: 0 })
  declare executionTimeMs?: number;

  @Prop({ type: Number, min: 0 })
  declare memoryUsageKiB?: number;

  @Prop({ type: Date })
  declare judgedAt?: Date;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const CodeRunSchema = SchemaFactory.createForClass(CodeRun);
CodeRunSchema.index({ userId: 1, createdAt: -1 });
CodeRunSchema.index({ status: 1, createdAt: 1 });
