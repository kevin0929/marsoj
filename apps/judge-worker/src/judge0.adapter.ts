import { findJudgeLimitViolation, getJudgeLimits } from '@marsoj/validation';
import {
  batchInputName,
  createBatchScript,
  parseBatchOutput,
} from './batch-script';
import { createZip } from './zip';

const MULTI_FILE_LANGUAGE_ID = 89;
const ELF_MAGIC = Buffer.from('\x7fELF', 'latin1');

export interface Judge0Result {
  stdout: Buffer;
  stderr: Buffer;
  status:
    | 'accepted'
    | 'time_limit_exceeded'
    | 'memory_limit_exceeded'
    | 'runtime_error'
    | 'compilation_error'
    | 'output_limit_exceeded'
    | 'internal_error';
  executionTimeMs?: number;
  memoryUsageKiB?: number;
  rawStatus: { id: number; description: string };
}

interface Judge0WireResult {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  time?: string | number | null;
  memory?: number | null;
  status?: { id?: number; description?: string };
}

export class JudgeConfigurationError extends Error {}
export class JudgeTransientError extends Error {}

export interface JudgeRequest {
  sourceCode: string;
  stdin: Buffer;
  languageId: number;
  timeLimitMs: number;
  memoryLimitKiB: number;
  program?: CompiledProgram;
}

export interface CompiledProgram {
  binary: Buffer;
  runCommand: string;
}

export interface BatchRequest extends Omit<JudgeRequest, 'stdin'> {
  stdins: Buffer[];
}

export interface BatchResult {
  compileFailure?: Judge0Result;
  casesWithinLimit: number;
  /** Time used by all finished cases, as measured inside the sandbox. */
  finishedMs: number;
  /** Leading cases that ran cleanly. Missing when the batch was stopped. */
  results?: Judge0Result[];
}

interface Judge0Language {
  source_file?: string | null;
  compile_cmd?: string | null;
  run_cmd?: string | null;
}

export class Judge0Adapter {
  private readonly baseUrl = process.env.JUDGE0_API_URL?.replace(/\/+$/, '');
  private readonly apiKey = process.env.JUDGE0_API_KEY;
  private readonly pollIntervalMs = readNumber(
    'JUDGE0_POLL_INTERVAL_MS',
    250,
    50,
    5000,
  );
  private readonly pollTimeoutMs = readNumber(
    'JUDGE0_POLL_TIMEOUT_MS',
    120_000,
    1000,
    600_000,
  );
  private readonly limits = getJudgeLimits();
  private readonly languages = new Map<number, Judge0Language>();

  async execute(request: JudgeRequest): Promise<Judge0Result> {
    return this.runSubmission({
      ...(request.program
        ? {
            language_id: MULTI_FILE_LANGUAGE_ID,
            additional_files: createZip({
              'a.out': request.program.binary,
              run: request.program.runCommand,
            }).toString('base64'),
          }
        : {
            language_id: request.languageId,
            source_code: Buffer.from(request.sourceCode, 'utf8').toString(
              'base64',
            ),
          }),
      ...this.sandboxLimits(request),
      stdin: request.stdin.toString('base64'),
      cpu_extra_time: 0.5,
    });
  }

  /** Returns null when this language or this Judge0 cannot run a batch. */
  async executeBatch(request: BatchRequest): Promise<BatchResult | null> {
    const limits = this.sandboxLimits(request);
    const { program } = request;
    try {
      const language = await this.getLanguage(request.languageId);
      if (!language.source_file || !language.run_cmd) return null;
      const result = await this.runSubmission({
        ...limits,
        language_id: MULTI_FILE_LANGUAGE_ID,
        cpu_extra_time: 0,
        additional_files: createZip({
          ...(program
            ? { 'a.out': program.binary }
            : {
                [language.source_file]: request.sourceCode,
                ...(language.compile_cmd
                  ? { compile: compileScript(language.compile_cmd) }
                  : {}),
              }),
          ...Object.fromEntries(
            request.stdins.map((stdin, index) => [
              batchInputName(index),
              stdin,
            ]),
          ),
          run: createBatchScript(
            program?.runCommand ?? language.run_cmd,
            request.stdins.length,
          ),
        }).toString('base64'),
      });
      if (result.status === 'compilation_error')
        return { casesWithinLimit: 0, finishedMs: 0, compileFailure: result };

      const output = parseBatchOutput(result.stdout);
      if (!output) return null;
      // Only Judge0's own measurement proves the cases met the time limit. The
      // script's timings can be forged, so they only size the next batch.
      if (result.status === 'accepted' && output.outputs)
        return {
          casesWithinLimit: output.outputs.length,
          finishedMs: output.timesMs.reduce((sum, time) => sum + time, 0),
          results: output.outputs.map((stdout, index) => ({
            ...result,
            stdout,
            executionTimeMs: output.timesMs[index],
          })),
        };
      let finishedMs = 0;
      const casesWithinLimit = output.timesMs.filter((time) => {
        finishedMs += time;
        return finishedMs <= request.timeLimitMs * 0.8;
      }).length;
      return { casesWithinLimit, finishedMs };
    } catch (error) {
      if (error instanceof JudgeConfigurationError) return null;
      throw error;
    }
  }

  private sandboxLimits(request: {
    timeLimitMs: number;
    memoryLimitKiB: number;
  }) {
    if (!this.baseUrl)
      throw new JudgeConfigurationError('JUDGE0_API_URL is required.');
    const violation = findJudgeLimitViolation(request, this.limits);
    if (violation) throw new JudgeConfigurationError(violation);
    const cpuSeconds = request.timeLimitMs / 1000;
    return {
      cpu_time_limit: cpuSeconds,
      wall_time_limit: Math.min(
        this.limits.maxWallSeconds,
        Math.max(5, cpuSeconds * 3),
      ),
      memory_limit: request.memoryLimitKiB,
      stack_limit: Math.min(request.memoryLimitKiB, 64_000),
      max_processes_and_or_threads: this.limits.maxProcesses,
      max_file_size: this.limits.maxFileSizeKiB,
      enable_per_process_and_thread_memory_limit: true,
      enable_network: false,
    };
  }

  /**
   * Compiles once so testcases can share the binary. It has its own sandbox
   * because Judge0 would count the compiler's memory as the program's. Returns null when the source must be judged the ordinary way.
   */
  async compile(
    sourceCode: string,
    languageId: number,
  ): Promise<CompiledProgram | Judge0Result | null> {
    try {
      const language = await this.getLanguage(languageId);
      if (
        !language.compile_cmd ||
        !language.source_file ||
        !language.run_cmd ||
        !isBinaryLanguage(language)
      )
        return null;
      const result = await this.runSubmission({
        language_id: MULTI_FILE_LANGUAGE_ID,
        additional_files: createZip({
          [language.source_file]: sourceCode,
          compile: compileScript(language.compile_cmd),
          run: 'base64 -w0 a.out\n',
        }).toString('base64'),
        max_file_size: this.limits.maxFileSizeKiB,
        enable_network: false,
      });
      if (result.status === 'compilation_error') return result;
      const binary = Buffer.from(result.stdout.toString('latin1'), 'base64');
      if (result.status !== 'accepted' || !isElf(binary)) return null;
      return { binary, runCommand: `chmod +x a.out\n${language.run_cmd}\n` };
    } catch (error) {
      // This Judge0 does not offer multi-file programs.
      if (error instanceof JudgeConfigurationError) return null;
      throw error;
    }
  }

  private async getLanguage(id: number) {
    const known = this.languages.get(id);
    if (known) return known;
    const language = await this.request<Judge0Language>(`/languages/${id}`);
    this.languages.set(id, language);
    return language;
  }

  private async runSubmission(
    body: Record<string, unknown>,
  ): Promise<Judge0Result> {
    const created = await this.request<Judge0WireResult>(
      '/submissions/?base64_encoded=true&wait=false',
      { method: 'POST', body: JSON.stringify(body) },
    );
    if (!created.token)
      throw new JudgeTransientError(
        'Judge0 did not return a submission token.',
      );

    const deadline = Date.now() + this.pollTimeoutMs;
    while (Date.now() < deadline) {
      await delay(this.pollIntervalMs);
      const result = await this.request<Judge0WireResult>(
        `/submissions/${encodeURIComponent(created.token)}?base64_encoded=true&fields=stdout,stderr,time,memory,status`,
      );
      const status = result.status;
      if (!status || status.id === undefined || !status.description) {
        throw new JudgeTransientError('Judge0 returned an invalid result.');
      }
      if (status.id === 1 || status.id === 2) continue;
      const rawStatus = { id: status.id, description: status.description };
      return {
        stdout: decodeBase64(result.stdout),
        stderr: decodeBase64(result.stderr),
        status: mapJudge0Status(rawStatus),
        executionTimeMs: parseExecutionTime(result.time),
        memoryUsageKiB:
          typeof result.memory === 'number' ? result.memory : undefined,
        rawStatus,
      };
    }
    throw new JudgeTransientError('Judge0 result polling timed out.');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(this.apiKey ? { 'X-Auth-Token': this.apiKey } : {}),
          ...init?.headers,
        },
      });
      if (response.status >= 500 || response.status === 429) {
        throw new JudgeTransientError(`Judge0 returned ${response.status}.`);
      }
      if (!response.ok)
        throw new JudgeConfigurationError(
          `Judge0 rejected the request (${response.status}).`,
        );
      return (await response.json()) as T;
    } catch (error) {
      if (
        error instanceof JudgeTransientError ||
        error instanceof JudgeConfigurationError
      )
        throw error;
      throw new JudgeTransientError('Judge0 request failed.', { cause: error });
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function mapJudge0Status(status: {
  id: number;
  description: string;
}): Judge0Result['status'] {
  if (status.id === 3) return 'accepted';
  if (status.id === 5 || status.description === 'Time Limit Exceeded')
    return 'time_limit_exceeded';
  if (status.description === 'Memory Limit Exceeded')
    return 'memory_limit_exceeded';
  if (status.id === 6 || status.description === 'Compilation Error')
    return 'compilation_error';
  if (status.id === 8 || status.description === 'Runtime Error (SIGXFSZ)')
    return 'output_limit_exceeded';
  if (
    [7, 9, 10, 11, 12, 14].includes(status.id) ||
    status.description.startsWith('Runtime Error')
  )
    return 'runtime_error';
  return 'internal_error';
}

function isBinaryLanguage(language: Judge0Language) {
  return Boolean(language.compile_cmd && language.run_cmd?.endsWith('./a.out'));
}

function isElf(binary: Buffer) {
  return binary.subarray(0, 4).equals(ELF_MAGIC);
}

function compileScript(command: string) {
  return `${command.replace('%s', '')}\n`;
}

function decodeBase64(value?: string | null) {
  if (!value) return Buffer.alloc(0);
  return Buffer.from(value, 'base64');
}

function parseExecutionTime(value?: string | number | null) {
  if (value === null || value === undefined) return undefined;
  const seconds = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.round(seconds * 1000)
    : undefined;
}

function readNumber(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
