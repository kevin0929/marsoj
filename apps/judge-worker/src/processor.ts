import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { JudgeJobData, SubmissionStatus } from '@marsoj/shared-types';
import { Collection, ObjectId } from 'mongodb';
import type { Connection } from 'mongoose';
import Redis from 'ioredis';
import { compareOutput, type CheckerType } from './checker';
import {
  Judge0Adapter,
  JudgeConfigurationError,
  type Judge0Result,
} from './judge0.adapter';
import { ProgramRunner } from './program-runner';

interface ResourceRow {
  _id: ObjectId;
  userId: ObjectId;
  problemId: ObjectId;
  problemVersionId: ObjectId;
  contestId?: ObjectId;
  languageKey: string;
  languageVersion: string;
  judge0LanguageId: number;
  sourceExtension: string;
  sourceCode: string;
  stdin?: string;
  attemptId: string;
  status: SubmissionStatus;
  testcaseResults?: Array<Record<string, unknown>>;
}

interface ProblemVersionRow {
  snapshot: {
    checkerType: CheckerType;
    timeLimitMs: number;
    memoryLimitKiB: number;
    testcaseManifest: Array<{
      number: number;
      inputKey: string;
      outputKey: string;
    }>;
  };
}

interface TestcaseFiles {
  stdin: Buffer;
  expected: Buffer;
}

const RUN_OUTPUT_LIMIT_BYTES = 65_536;
// Judge0 caps both the extracted files and the collected output.
const BATCH_INPUT_LIMIT_BYTES = 4 * 1024 * 1024;
const BATCH_OUTPUT_LIMIT_BYTES = 1024 * 1024;

export class JudgeProcessor {
  private readonly adapter = new Judge0Adapter();
  private readonly storage = new S3Client({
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
  private readonly publisher = new Redis(redisOptions());
  private readonly bucket = process.env.S3_BUCKET ?? 'marsoj-private';
  private readonly submissions: Collection<ResourceRow>;
  private readonly runs: Collection<ResourceRow>;
  private readonly versions: Collection<ProblemVersionRow>;

  constructor(connection: Connection) {
    this.publisher.on('error', logConnectionError);
    const db = connection.db;
    if (!db) throw new Error('MongoDB is not connected.');
    this.submissions = db.collection<ResourceRow>('submissions');
    this.runs = db.collection<ResourceRow>('code_runs');
    this.versions = db.collection<ProblemVersionRow>('problem_versions');
  }

  async process(job: JudgeJobData) {
    const collection = job.type === 'submission' ? this.submissions : this.runs;
    const id = new ObjectId(job.resourceId);
    const row = await collection.findOne({ _id: id, attemptId: job.attemptId });
    if (!row || (row.status !== 'pending' && row.status !== 'judging')) return;

    const version = await this.versions.findOne({ _id: row.problemVersionId });
    if (!version || !row.judge0LanguageId) {
      await this.finishInternal(collection, row, job);
      return;
    }
    await collection.updateOne(
      { _id: id, attemptId: job.attemptId, status: 'pending' },
      { $set: { status: 'judging' } },
    );

    try {
      if (job.type === 'run') {
        await this.run(collection, row, version, job);
      } else {
        await this.submit(collection, row, version, job);
      }
    } catch (error) {
      if (error instanceof JudgeConfigurationError) {
        await this.finishInternal(collection, row, job);
        return;
      }
      throw error;
    }
  }

  async failAfterRetries(job: JudgeJobData) {
    const collection = job.type === 'submission' ? this.submissions : this.runs;
    const id = new ObjectId(job.resourceId);
    const row = await collection.findOne({ _id: id, attemptId: job.attemptId });
    if (!row || (row.status !== 'pending' && row.status !== 'judging')) return;
    await this.finishInternal(collection, row, job);
  }

  async close() {
    await Promise.all([this.publisher.quit(), this.storage.destroy()]);
  }

  async heartbeat() {
    await this.publisher.set('mars:judge-worker:heartbeat', '1', 'EX', 15);
  }

  private async submit(
    collection: Collection<ResourceRow>,
    row: ResourceRow,
    version: ProblemVersionRow,
    job: JudgeJobData,
  ) {
    const cases = version.snapshot.testcaseManifest;
    if (!cases?.length)
      throw new JudgeConfigurationError(
        'Published testcase manifest is empty.',
      );
    const testcaseResults: Array<Record<string, unknown>> = [];
    let finalStatus: SubmissionStatus = 'accepted';
    let maxTime = 0;
    let maxMemory = 0;

    const runner = new ProgramRunner(
      this.adapter,
      {
        sourceCode: row.sourceCode,
        languageId: row.judge0LanguageId,
        timeLimitMs: version.snapshot.timeLimitMs,
        memoryLimitKiB: version.snapshot.memoryLimitKiB,
      },
      cases.length,
    );
    const judge = (result: Judge0Result, expected: Buffer): SubmissionStatus =>
      result.status !== 'accepted'
        ? result.status
        : compareOutput(version.snapshot.checkerType, result.stdout, expected)
          ? 'accepted'
          : 'wrong_answer';
    const loaded = new Map<number, TestcaseFiles>();
    const load = async (index: number) => {
      const files =
        loaded.get(index) ?? (await this.getTestcase(cases[index]!));
      loaded.set(index, files);
      return files;
    };
    const batched = new Map<number, Judge0Result>();
    let runAlone = -1;

    for (let index = 0; index < cases.length; index += 1) {
      const testcase = cases[index]!;
      while (
        !batched.has(index) &&
        index !== runAlone &&
        runner.batchSize > 1
      ) {
        const stdins = await collectBatch(
          load,
          index,
          Math.min(cases.length, index + runner.batchSize),
        );
        if (stdins.length < 2) break;
        const { results, runAloneOffset } = await runner.runBatch(stdins);
        results.forEach((result, offset) =>
          batched.set(index + offset, result),
        );
        if (runAloneOffset !== undefined) runAlone = index + runAloneOffset;
      }
      const { stdin, expected } = await load(index);
      loaded.delete(index);
      let result = batched.get(index);
      batched.delete(index);
      // A shared sandbox only ever confirms a pass.
      if (!result || judge(result, expected) !== 'accepted')
        result = await runner.runOne(stdin);
      const status = judge(result, expected);
      maxTime = Math.max(maxTime, result.executionTimeMs ?? 0);
      maxMemory = Math.max(maxMemory, result.memoryUsageKiB ?? 0);
      testcaseResults.push(safeTestcaseResult(testcase.number, status, result));
      if (!batched.has(index + 1) || status !== 'accepted') {
        const progress = await collection.updateOne(
          { _id: row._id, attemptId: job.attemptId, status: 'judging' },
          {
            $set: {
              testcaseResults,
              executionTimeMs: maxTime,
              memoryUsageKiB: maxMemory,
            },
          },
        );
        // Another run already finished or replaced this attempt.
        if (!progress.matchedCount) return;
      }
      if (status !== 'accepted') {
        finalStatus = status;
        for (const remaining of cases.slice(index + 1)) {
          testcaseResults.push({
            testcaseNumber: remaining.number,
            status: 'not_run',
          });
        }
        break;
      }
    }
    const finished = await collection.updateOne(
      { _id: row._id, attemptId: job.attemptId, status: 'judging' },
      {
        $set: {
          status: finalStatus,
          testcaseResults,
          executionTimeMs: maxTime,
          memoryUsageKiB: maxMemory,
          judgedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
    if (finished.matchedCount) await this.notify(job, row, finalStatus);
  }

  private async run(
    collection: Collection<ResourceRow>,
    row: ResourceRow,
    version: ProblemVersionRow,
    job: JudgeJobData,
  ) {
    const result = await this.adapter.execute({
      sourceCode: row.sourceCode,
      stdin: Buffer.from(row.stdin ?? '', 'utf8'),
      languageId: row.judge0LanguageId,
      timeLimitMs: version.snapshot.timeLimitMs,
      memoryLimitKiB: version.snapshot.memoryLimitKiB,
    });
    const stdout = result.stdout
      .subarray(0, RUN_OUTPUT_LIMIT_BYTES)
      .toString('utf8');
    const stderr = result.stderr
      .subarray(0, RUN_OUTPUT_LIMIT_BYTES)
      .toString('utf8');
    const status =
      result.stdout.byteLength > RUN_OUTPUT_LIMIT_BYTES ||
      result.stderr.byteLength > RUN_OUTPUT_LIMIT_BYTES
        ? 'output_limit_exceeded'
        : result.status;
    await collection.updateOne(
      { _id: row._id, attemptId: job.attemptId, status: 'judging' },
      {
        $set: {
          status,
          stdout,
          stderr,
          executionTimeMs: result.executionTimeMs,
          memoryUsageKiB: result.memoryUsageKiB,
          judgedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
    await this.notify(job, row, status);
  }

  private async finishInternal(
    collection: Collection<ResourceRow>,
    row: ResourceRow,
    job: JudgeJobData,
  ) {
    const finished = await collection.updateOne(
      {
        _id: row._id,
        attemptId: job.attemptId,
        status: { $in: ['pending', 'judging'] },
      },
      {
        $set: {
          status: 'internal_error',
          judgedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
    if (finished.matchedCount) await this.notify(job, row, 'internal_error');
  }

  private async getTestcase(testcase: {
    inputKey: string;
    outputKey: string;
  }): Promise<TestcaseFiles> {
    const [stdin, expected] = await Promise.all([
      this.getObject(testcase.inputKey),
      this.getObject(testcase.outputKey),
    ]);
    return { stdin, expected };
  }

  private async getObject(key: string) {
    const response = await this.storage.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!response.Body)
      throw new Error('Object storage returned an empty testcase object.');
    const bytes = Buffer.from(await response.Body.transformToByteArray());
    const maxBytes = readNumber(
      'TESTCASE_FILE_MAX_BYTES',
      8 * 1024 * 1024,
      100 * 1024 * 1024,
    );
    if (bytes.byteLength > maxBytes)
      throw new Error('Testcase object exceeds configured size.');
    return bytes;
  }

  private async notify(
    job: JudgeJobData,
    row: ResourceRow,
    status: SubmissionStatus,
  ) {
    if (job.type !== 'submission') return;
    const event = {
      submissionId: job.resourceId,
      userId: row.userId.toString(),
      ...(row.contestId ? { contestId: row.contestId.toString() } : {}),
      status,
      updatedAt: new Date().toISOString(),
    };
    await this.publisher
      .publish('mars:submission.updated', JSON.stringify(event))
      .catch(() => undefined);
  }
}

async function collectBatch(
  load: (index: number) => Promise<TestcaseFiles>,
  start: number,
  end: number,
) {
  const stdins: Buffer[] = [];
  let inputBytes = 0;
  let outputBytes = 0;
  for (let index = start; index < end; index += 1) {
    const { stdin, expected } = await load(index);
    inputBytes += stdin.length;
    outputBytes += expected.length;
    if (
      inputBytes > BATCH_INPUT_LIMIT_BYTES ||
      outputBytes > BATCH_OUTPUT_LIMIT_BYTES
    )
      break;
    stdins.push(stdin);
  }
  return stdins;
}

function logConnectionError(error: Error) {
  process.stderr.write(`Redis publisher error: ${error.name}\n`);
}

function safeTestcaseResult(
  testcaseNumber: number,
  status: SubmissionStatus,
  result: Judge0Result,
) {
  return {
    testcaseNumber,
    status,
    executionTimeMs: result.executionTimeMs,
    memoryUsageKiB: result.memoryUsageKiB,
  };
}

function readNumber(name: string, fallback: number, maximum: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be between 1 and ${maximum}.`);
  }
  return value;
}

function redisOptions() {
  const port = Number(process.env.REDIS_PORT ?? 6379);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('REDIS_PORT must be a valid TCP port.');
  return {
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };
}
