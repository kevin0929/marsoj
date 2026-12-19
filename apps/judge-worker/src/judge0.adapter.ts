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
  private readonly maxCpuSeconds = readNumber(
    'JUDGE0_MAX_CPU_TIME_SECONDS',
    15,
    0.1,
    3600,
  );
  private readonly maxWallSeconds = readNumber(
    'JUDGE0_MAX_WALL_TIME_SECONDS',
    20,
    1,
    7200,
  );
  private readonly maxMemoryKiB = readNumber(
    'JUDGE0_MAX_MEMORY_KIB',
    256_000,
    1,
    2_097_152,
  );
  private readonly maxProcesses = readNumber(
    'JUDGE0_MAX_PROCESSES',
    60,
    1,
    120,
  );
  private readonly maxFileSizeKiB = readNumber(
    'JUDGE0_MAX_FILE_SIZE_KIB',
    1024,
    1,
    4096,
  );

  async execute(request: JudgeRequest): Promise<Judge0Result> {
    if (!this.baseUrl)
      throw new JudgeConfigurationError('JUDGE0_API_URL is required.');
    const cpuSeconds = request.timeLimitMs / 1000;
    const wallSeconds = Math.min(
      this.maxWallSeconds,
      Math.max(cpuSeconds, 5, cpuSeconds * 3),
    );
    if (
      cpuSeconds > this.maxCpuSeconds ||
      wallSeconds > this.maxWallSeconds ||
      request.memoryLimitKiB > this.maxMemoryKiB
    ) {
      throw new JudgeConfigurationError(
        'Problem resource limits exceed the configured Judge0 limits.',
      );
    }

    const created = await this.request<Judge0WireResult>(
      '/submissions/?base64_encoded=true&wait=false',
      {
        method: 'POST',
        body: JSON.stringify({
          source_code: Buffer.from(request.sourceCode, 'utf8').toString(
            'base64',
          ),
          language_id: request.languageId,
          stdin: request.stdin.toString('base64'),
          cpu_time_limit: cpuSeconds,
          cpu_extra_time: 0.5,
          wall_time_limit: wallSeconds,
          memory_limit: request.memoryLimitKiB,
          stack_limit: Math.min(request.memoryLimitKiB, 64_000),
          max_processes_and_or_threads: this.maxProcesses,
          max_file_size: this.maxFileSizeKiB,
          enable_per_process_and_thread_memory_limit: true,
          enable_network: false,
        }),
      },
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
