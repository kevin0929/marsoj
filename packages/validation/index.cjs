const process = require('node:process');
const { z } = require('zod');

const portSchema = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(65535));

function readNumber(env, name, fallback, minimum, maximum) {
  const raw = env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

// The API and the Judge Worker must agree on these limits. Otherwise the API
// publishes problems that the worker can only answer with an internal error.
function getJudgeLimits(env = process.env) {
  return {
    maxCpuSeconds: readNumber(
      env,
      'JUDGE0_MAX_CPU_TIME_SECONDS',
      30,
      0.1,
      3600,
    ),
    maxWallSeconds: readNumber(
      env,
      'JUDGE0_MAX_WALL_TIME_SECONDS',
      60,
      1,
      7200,
    ),
    maxMemoryKiB: readNumber(
      env,
      'JUDGE0_MAX_MEMORY_KIB',
      512_000,
      1,
      2_097_152,
    ),
    maxProcesses: readNumber(env, 'JUDGE0_MAX_PROCESSES', 60, 1, 120),
    maxFileSizeKiB: readNumber(env, 'JUDGE0_MAX_FILE_SIZE_KIB', 4096, 1, 4096),
  };
}

function findJudgeLimitViolation(problem, limits = getJudgeLimits()) {
  const maxTimeMs =
    Math.min(limits.maxCpuSeconds, limits.maxWallSeconds) * 1000;
  if (problem.timeLimitMs > maxTimeMs)
    return `時間限制 ${problem.timeLimitMs} ms 超過評測上限 ${maxTimeMs} ms。`;
  if (problem.memoryLimitKiB > limits.maxMemoryKiB)
    return `記憶體限制 ${problem.memoryLimitKiB} KiB 超過評測上限 ${limits.maxMemoryKiB} KiB。`;
  return null;
}

module.exports = { portSchema, getJudgeLimits, findJudgeLimitViolation };
