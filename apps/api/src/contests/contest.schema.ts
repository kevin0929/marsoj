import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export enum ContestStatus {
  Draft = 'draft',
  Upcoming = 'upcoming',
  Running = 'running',
  Ended = 'ended',
  Finalized = 'finalized',
  Cancelled = 'cancelled',
}

export enum ContestVisibility {
  Public = 'public',
  Private = 'private',
}

export enum ContestType {
  Icpc = 'icpc',
}

@Schema({ _id: false })
export class ContestProblem {
  @Prop({ type: Types.ObjectId, ref: 'Problem', required: true })
  declare problemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ProblemVersion', required: true })
  declare problemVersionId: Types.ObjectId;

  @Prop({ type: String, required: true, match: /^[A-Z]$/ })
  declare label: string;
}

const ContestProblemSchema = SchemaFactory.createForClass(ContestProblem);

@Schema({ collection: 'contests', timestamps: true })
export class Contest {
  @Prop({
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    match: /^[A-Z0-9][A-Z0-9_-]{0,31}$/,
  })
  declare contestCode: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  declare title: string;

  @Prop({ type: String, default: '', maxlength: 50_000 })
  declare description: string;

  @Prop({ type: Date, required: true })
  declare startAt: Date;

  @Prop({ type: Date, required: true })
  declare endAt: Date;

  @Prop({ type: String, enum: ContestType, default: ContestType.Icpc })
  declare type: ContestType;

  @Prop({ type: [ContestProblemSchema], default: [] })
  declare problems: ContestProblem[];

  @Prop({ type: String, enum: ContestVisibility, required: true })
  declare visibility: ContestVisibility;

  @Prop({ type: Number, default: 20, min: 0, max: 120 })
  declare penaltyMinutes: number;

  @Prop({ type: [String], default: [] })
  declare allowedLanguages: string[];

  @Prop({ type: String, default: '', maxlength: 50_000 })
  declare rules: string;

  @Prop({ type: String, enum: ContestStatus, default: ContestStatus.Draft })
  declare status: ContestStatus;

  @Prop({ type: Types.ObjectId, required: true, ref: 'User' })
  declare createdBy: Types.ObjectId;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const ContestSchema = SchemaFactory.createForClass(Contest);
ContestSchema.path('endAt').validate(function (this: Contest, value: Date) {
  return value.getTime() > this.startAt?.getTime();
}, 'endAt must be after startAt');
ContestSchema.path('problems').validate(
  (value: ContestProblem[]) =>
    value.length <= 26 &&
    new Set(value.map((problem) => problem.label)).size === value.length &&
    new Set(value.map((problem) => String(problem.problemId))).size ===
      value.length,
  'Contest problems must be unique and limited to 26',
);
ContestSchema.index({ visibility: 1, startAt: -1 });
ContestSchema.index({ status: 1, startAt: 1 });

@Schema({
  collection: 'contest_participants',
  timestamps: { createdAt: 'joinedAt', updatedAt: false },
})
export class ContestParticipant {
  @Prop({ type: Types.ObjectId, required: true, ref: 'Contest' })
  declare contestId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, ref: 'User' })
  declare userId: Types.ObjectId;

  declare joinedAt: Date;
}

export const ContestParticipantSchema =
  SchemaFactory.createForClass(ContestParticipant);
ContestParticipantSchema.index({ contestId: 1, userId: 1 }, { unique: true });

@Schema({ _id: false })
export class StandingProblem {
  @Prop({ type: Types.ObjectId, required: true, ref: 'ProblemVersion' })
  declare problemVersionId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 0 })
  declare wrongAttempts: number;

  @Prop({ type: Number, min: 0, default: null })
  declare acceptedAtMinute: number | null;
}

const StandingProblemSchema = SchemaFactory.createForClass(StandingProblem);

@Schema({ collection: 'contest_standings', timestamps: true })
export class ContestStandingRecord {
  @Prop({ type: Types.ObjectId, required: true, ref: 'Contest' })
  declare contestId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, ref: 'User' })
  declare userId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 0 })
  declare solved: number;

  @Prop({ type: Number, required: true, min: 0 })
  declare penaltyMinutes: number;

  @Prop({ type: [StandingProblemSchema], default: [] })
  declare problems: StandingProblem[];

  @Prop({ type: Number, required: true, min: 0 })
  declare revision: number;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const ContestStandingRecordSchema = SchemaFactory.createForClass(
  ContestStandingRecord,
);
ContestStandingRecordSchema.index(
  { contestId: 1, userId: 1 },
  { unique: true },
);
ContestStandingRecordSchema.index({
  contestId: 1,
  solved: -1,
  penaltyMinutes: 1,
});
