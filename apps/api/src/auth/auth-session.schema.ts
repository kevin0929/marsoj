import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, type Types } from 'mongoose';
import { User } from '../users/user.schema';

@Schema({ collection: 'auth_sessions', timestamps: true })
export class AuthSession {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  declare userId: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true, select: false })
  declare tokenHash: string;

  @Prop({ type: Date, required: true, expires: 0 })
  declare expiresAt: Date;

  @Prop({ type: Date })
  declare revokedAt?: Date;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const AuthSessionSchema = SchemaFactory.createForClass(AuthSession);
