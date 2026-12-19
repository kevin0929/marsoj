import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum LanguageKey {
  C = 'c',
  Cpp = 'cpp',
  Python = 'python',
  Java = 'java',
}

@Schema({ collection: 'languages', timestamps: true })
export class Language {
  @Prop({ type: String, enum: LanguageKey, required: true, unique: true })
  declare key: LanguageKey;

  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  declare displayName: string;

  @Prop({ type: Number, min: 1 })
  declare judge0Id?: number;

  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  declare version: string;

  @Prop({ type: String, required: true })
  declare sourceExtension: string;

  @Prop({ type: Boolean, default: false })
  declare enabled: boolean;

  declare createdAt: Date;
  declare updatedAt: Date;
}

export const LanguageSchema = SchemaFactory.createForClass(Language);
LanguageSchema.index({ enabled: 1, key: 1 });
