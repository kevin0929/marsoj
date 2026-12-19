import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { SubmissionStatus } from '@marsoj/shared-types';
import type { TestcaseResult } from './submission.schema';

@Schema({
  collection: 'evaluation_attempts',
  timestamps: { createdAt: true, updatedAt: false },
})
export class EvaluationAttempt {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  declare submissionId: Types.ObjectId;
  @Prop({ type: String, required: true })
  declare attemptId: string;
  @Prop({ type: String, required: true })
  declare status: SubmissionStatus;
  @Prop({ type: [Object], default: [] })
  declare testcaseResults: TestcaseResult[];
  @Prop({ type: Number })
  declare executionTimeMs?: number;
  @Prop({ type: Number })
  declare memoryUsageKiB?: number;
  @Prop({ type: Date })
  declare judgedAt?: Date;
  declare createdAt: Date;
}

export const EvaluationAttemptSchema =
  SchemaFactory.createForClass(EvaluationAttempt);
EvaluationAttemptSchema.index(
  { submissionId: 1, attemptId: 1 },
  { unique: true },
);
