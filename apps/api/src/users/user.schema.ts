import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum UserRole {
  User = 'user',
  Admin = 'admin',
}

export enum UserStatus {
  Active = 'active',
  Disabled = 'disabled',
}

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ type: String, required: true, trim: true, unique: true })
  declare username: string;

  @Prop({ type: String, required: true, trim: true })
  declare displayName: string;

  @Prop({ type: String, required: true, select: false })
  declare passwordHash: string;

  @Prop({ type: String, trim: true })
  declare email?: string;

  @Prop({ type: String, trim: true })
  declare group?: string;

  @Prop({
    type: String,
    enum: UserRole,
    required: true,
    default: UserRole.User,
  })
  declare role: UserRole;

  @Prop({
    type: String,
    enum: UserStatus,
    required: true,
    default: UserStatus.Active,
  })
  declare status: UserStatus;

  @Prop({ type: Date })
  declare lastLoginAt?: Date;

  @Prop({ type: Boolean, immutable: true, select: false })
  declare initialAdmin?: true;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index(
  { initialAdmin: 1 },
  { unique: true, partialFilterExpression: { initialAdmin: true } },
);
