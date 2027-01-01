import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { getJudgeLimits } from '@marsoj/validation';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import yauzl from 'yauzl';
import { Problem } from './problem.schema';

const MIB = 1024 * 1024;

function configuredLimit(name: string, fallback: number, maximum: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  if (!/^[1-9][0-9]*$/.test(raw)) {
    throw new Error(`${name} must be a positive integer.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > maximum) {
    throw new Error(`${name} exceeds the supported maximum.`);
  }
  return value;
}

export const testcaseLimits = Object.freeze({
  archiveBytes: configuredLimit('TESTCASE_ZIP_MAX_BYTES', 50 * MIB, 200 * MIB),
  totalBytes: configuredLimit(
    'TESTCASE_TOTAL_MAX_BYTES',
    100 * MIB,
    1024 * MIB,
  ),
  fileBytes: configuredLimit('TESTCASE_FILE_MAX_BYTES', 8 * MIB, 100 * MIB),
  fileCount: configuredLimit('TESTCASE_FILE_MAX_COUNT', 500, 10_000),
  compressionRatio: configuredLimit(
    'TESTCASE_MAX_COMPRESSION_RATIO',
    100,
    10_000,
  ),
});

export interface ValidatedTestcase {
  number: number;
  input: Buffer;
  output: Buffer;
}

@Injectable()
export class TestcaseStorageService implements OnModuleInit {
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

  constructor(
    @InjectModel(Problem.name) private readonly problems: Model<Problem>,
  ) {}

  async onModuleInit() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(
          new CreateBucketCommand({ Bucket: this.bucket }),
        );
      } catch (error) {
        throw new Error(
          `Cannot initialize private object bucket "${this.bucket}".`,
          { cause: error },
        );
      }
    }
  }

  async upload(problemId: string, archive: Buffer) {
    if (
      archive.byteLength === 0 ||
      archive.byteLength > testcaseLimits.archiveBytes
    ) {
      throw new BadRequestException(
        `ZIP archive must be between 1 byte and ${Math.floor(testcaseLimits.archiveBytes / MIB)} MiB.`,
      );
    }
    let testcases: ValidatedTestcase[];
    try {
      testcases = await validateTestcaseZip(archive);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid testcase archive.',
      );
    }
    const { maxFileSizeKiB } = getJudgeLimits();
    const oversized = testcases.find(
      (testcase) => testcase.output.byteLength > maxFileSizeKiB * 1024,
    );
    if (oversized)
      throw new BadRequestException(
        `測資 ${oversized.number} 的輸出超過評測上限 ${maxFileSizeKiB} KiB。`,
      );
    const problem = await this.problems
      .findById(problemId)
      .select('_id problemCode')
      .lean();
    if (!problem) throw new NotFoundException('Problem not found.');

    const prefix = `problems/${problem._id.toString()}/testcases/${randomUUID()}`;
    const manifest: Array<{
      number: number;
      inputKey: string;
      outputKey: string;
    }> = [];
    try {
      for (const testcase of testcases) {
        const inputKey = `${prefix}/${testcase.number}.in`;
        const outputKey = `${prefix}/${testcase.number}.out`;
        await Promise.all([
          this.client.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: inputKey,
              Body: testcase.input,
              ContentType: 'text/plain; charset=utf-8',
            }),
          ),
          this.client.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: outputKey,
              Body: testcase.output,
              ContentType: 'text/plain; charset=utf-8',
            }),
          ),
        ]);
        manifest.push({ number: testcase.number, inputKey, outputKey });
      }

      await this.problems.updateOne(
        { _id: problem._id },
        { $set: { testcaseManifest: manifest } },
      );
      return { problemCode: problem.problemCode, files: manifest.length * 2 };
    } catch (error) {
      // Keep incomplete objects unreachable; a later maintenance job can remove them.
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException(
        'Could not store testcase archive.',
      );
    }
  }
}

export async function validateTestcaseZip(
  archive: Buffer,
): Promise<ValidatedTestcase[]> {
  const files = new Map<string, Buffer>();
  let totalBytes = 0;
  let fileCount = 0;

  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) => {
    yauzl.fromBuffer(
      archive,
      { lazyEntries: true, decodeStrings: true, validateEntrySizes: true },
      (error, opened) => {
        if (error || !opened) reject(new Error('Invalid ZIP archive.'));
        else resolve(opened);
      },
    );
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      zip.close();
      reject(new Error(message));
    };
    zip.on('error', () => fail('Invalid ZIP archive.'));
    zip.on('end', () => {
      if (settled) return;
      settled = true;
      const numbers = new Map<number, { input?: Buffer; output?: Buffer }>();
      for (const [name, data] of files) {
        const match = /^([0-9]+)\.(in|out)$/.exec(name);
        if (!match)
          return reject(new Error(`Invalid testcase filename: ${name}`));
        const number = Number(match[1]);
        if (!Number.isSafeInteger(number) || number < 1)
          return reject(new Error(`Invalid testcase filename: ${name}`));
        const pair = numbers.get(number) ?? {};
        const key = match[2] === 'in' ? 'input' : 'output';
        if (pair[key])
          return reject(new Error(`Duplicate testcase file: ${name}`));
        pair[key] = data;
        numbers.set(number, pair);
      }
      const ordered = [...numbers.entries()].sort(([a], [b]) => a - b);
      if (!ordered.length)
        return reject(new Error('ZIP archive contains no testcases.'));
      for (const [number, pair] of ordered) {
        if (!pair.input || !pair.output)
          return reject(
            new Error(`Testcase ${number} is missing its .in or .out file.`),
          );
        if (!isUtf8(pair.input) || !isUtf8(pair.output))
          return reject(new Error(`Testcase ${number} must be UTF-8 text.`));
      }
      resolve(
        ordered.map(([number, pair]) => ({
          number,
          input: pair.input!,
          output: pair.output!,
        })),
      );
    });

    zip.readEntry();
    zip.on('entry', (entry: yauzl.Entry) => {
      if (settled) return;
      const name = entry.fileName;
      const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
      if (
        name.includes('/') ||
        name.includes('\\') ||
        name === '.' ||
        name === '..' ||
        mode === 0o120000 ||
        name.endsWith('/')
      ) {
        return fail(`Illegal ZIP path or file type: ${name}`);
      }
      fileCount += 1;
      if (fileCount > testcaseLimits.fileCount)
        return fail('ZIP archive contains too many files.');
      if (entry.uncompressedSize > testcaseLimits.fileBytes)
        return fail(`File exceeds 8 MiB: ${name}`);
      totalBytes += entry.uncompressedSize;
      if (totalBytes > testcaseLimits.totalBytes)
        return fail('ZIP archive expands beyond 100 MiB.');
      if (
        entry.uncompressedSize > 0 &&
        (entry.compressedSize === 0 ||
          entry.uncompressedSize / entry.compressedSize >
            testcaseLimits.compressionRatio)
      ) {
        return fail(`Compression ratio exceeds the allowed limit: ${name}`);
      }
      zip.openReadStream(entry, (error, stream) => {
        if (error || !stream) return fail(`Could not read ZIP entry: ${name}`);
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > testcaseLimits.fileBytes) {
            stream.destroy(new Error('File size limit exceeded.'));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('error', () => fail(`Could not read ZIP entry: ${name}`));
        stream.on('end', () => {
          if (settled) return;
          if (size !== entry.uncompressedSize)
            return fail(`Invalid uncompressed size: ${name}`);
          files.set(name, Buffer.concat(chunks));
          zip.readEntry();
        });
      });
    });
  });
}

function isUtf8(value: Buffer) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(value);
    return true;
  } catch {
    return false;
  }
}
