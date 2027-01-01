export const submissionStatusLabels: Record<string, string> = {
  pending: '等待評測',
  judging: '評測中',
  accepted: 'Accepted',
  wrong_answer: 'Wrong Answer',
  time_limit_exceeded: 'Time Limit Exceeded',
  memory_limit_exceeded: 'Memory Limit Exceeded',
  runtime_error: 'Runtime Error',
  compilation_error: 'Compilation Error',
  output_limit_exceeded: 'Output Limit Exceeded',
  internal_error: '評測系統錯誤',
};

export function submissionStatusTone(status: string) {
  if (status === 'accepted') return 'bg-green-100 text-green-800';
  if (status === 'pending' || status === 'judging')
    return 'bg-blue-100 text-blue-800';
  if (status === 'time_limit_exceeded' || status === 'memory_limit_exceeded')
    return 'bg-amber-100 text-amber-900';
  if (status === 'internal_error') return 'bg-gray-200 text-gray-800';
  return 'bg-red-100 text-red-800';
}
