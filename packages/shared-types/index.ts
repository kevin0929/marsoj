export interface HealthResponse {
  status: 'ok';
}

export const submissionStatuses = [
  'pending',
  'judging',
  'accepted',
  'wrong_answer',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'runtime_error',
  'compilation_error',
  'output_limit_exceeded',
  'internal_error',
] as const;

export type SubmissionStatus = (typeof submissionStatuses)[number];

export interface PublicLanguage {
  key: 'c' | 'cpp' | 'python' | 'java';
  displayName: string;
  version: string;
}

export interface TestcaseResultSummary {
  testcaseNumber: number;
  status: SubmissionStatus | 'not_run';
  executionTimeMs?: number;
  memoryUsageKiB?: number;
}

export type JudgeJobData =
  | { type: 'submission'; resourceId: string; attemptId: string }
  | { type: 'run'; resourceId: string; attemptId: string };

export interface SubmissionUpdatedEvent {
  submissionId: string;
  userId: string;
  contestId?: string;
  status: SubmissionStatus;
  updatedAt: string;
}
