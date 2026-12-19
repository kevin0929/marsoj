import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { Asset } from './asset.schema';

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const imageTypes = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
] as const;
type ImageType = (typeof imageTypes)[number];

export function detectImageType(data: Buffer): ImageType | undefined {
  if (
    data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return 'image/png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff)
    return 'image/jpeg';
  if (['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6)))
    return 'image/gif';
  if (
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  return undefined;
}

@Injectable()
export class AssetStorageService {
  private readonly bucket = process.env.S3_BUCKET ?? 'marsoj-private';
  private readonly client = new S3Client({
    region: process.env.S3_REGION ?? 'us-east-1',
    endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
    forcePathStyle: true,
    credentials: {
      accessKeyId:
        process.env.S3_ACCESS_KEY || process.env.MINIO_ROOT_USER || '',
      secretAccessKey:
        process.env.S3_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD || '',
    },
  });

  constructor(@InjectModel(Asset.name) private readonly assets: Model<Asset>) {}

  async upload(file: Express.Multer.File) {
    if (!file.buffer.length || file.buffer.length > IMAGE_MAX_BYTES) {
      throw new BadRequestException('圖片大小必須介於 1 byte 至 5 MiB。');
    }
    const actualType = detectImageType(file.buffer);
    if (
      !actualType ||
      actualType !== file.mimetype ||
      !imageTypes.includes(file.mimetype as ImageType)
    ) {
      throw new BadRequestException('僅接受 PNG、JPEG、GIF 或 WebP 圖片。');
    }
    const id = randomUUID();
    const objectKey = `assets/${id}`;
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
          Body: file.buffer,
          ContentType: actualType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      await this.assets.create({
        assetId: id,
        objectKey,
        contentType: actualType,
        size: file.buffer.length,
      });
      return {
        id,
        url: `/api/v1/assets/${id}`,
        contentType: actualType,
        size: file.buffer.length,
      };
    } catch (error) {
      await this.client
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }))
        .catch(() => undefined);
      throw new ServiceUnavailableException('無法儲存圖片。', { cause: error });
    }
  }

  async get(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new NotFoundException('圖片不存在。');
    const asset = await this.assets.findOne({ assetId: id }).lean();
    if (!asset) throw new NotFoundException('圖片不存在。');
    try {
      const result = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: asset.objectKey }),
      );
      if (!result.Body) throw new Error('Empty object body.');
      return {
        body: Buffer.from(await result.Body.transformToByteArray()),
        contentType: asset.contentType,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException('無法讀取圖片。', { cause: error });
    }
  }
}
