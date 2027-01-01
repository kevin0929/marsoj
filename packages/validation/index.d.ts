import type { ZodType } from 'zod';

export const portSchema: ZodType<number>;

export interface JudgeLimits {
  maxCpuSeconds: number;
  maxWallSeconds: number;
  maxMemoryKiB: number;
  maxProcesses: number;
  maxFileSizeKiB: number;
}

export function getJudgeLimits(
  env?: Record<string, string | undefined>,
): JudgeLimits;

export function findJudgeLimitViolation(
  problem: { timeLimitMs: number; memoryLimitKiB: number },
  limits?: JudgeLimits,
): string | null;
