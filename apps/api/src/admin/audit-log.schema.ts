import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({
  collection: 'audit_logs',
  timestamps: { createdAt: true, updatedAt: false },
})
export class AuditLog {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  declare actorId: Types.ObjectId;
  @Prop({ type: String, required: true, maxlength: 80 })
  declare action: string;
  @Prop({ type: String, required: true, maxlength: 160 })
  declare target: string;
  @Prop({ type: Object, default: {} })
  declare details: Record<string, string | number>;
  declare createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
