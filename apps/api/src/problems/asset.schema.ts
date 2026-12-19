import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({
  collection: 'assets',
  timestamps: { createdAt: true, updatedAt: false },
})
export class Asset {
  @Prop({ type: String, required: true, unique: true })
  declare assetId: string;

  @Prop({ type: String, required: true, unique: true })
  declare objectKey: string;

  @Prop({
    type: String,
    required: true,
    enum: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
  })
  declare contentType: string;

  @Prop({ type: Number, required: true, min: 1 })
  declare size: number;

  declare createdAt: Date;
}

export const AssetSchema = SchemaFactory.createForClass(Asset);
