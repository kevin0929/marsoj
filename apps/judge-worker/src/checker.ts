export type CheckerType = 'token' | 'exact';

export function compareOutput(
  checker: CheckerType,
  actual: Buffer,
  expected: Buffer,
): boolean {
  if (checker === 'exact') return actual.equals(expected);
  return (
    normalizeTokens(actual.toString('utf8')) ===
    normalizeTokens(expected.toString('utf8'))
  );
}

function normalizeTokens(value: string) {
  return value.trim().split(/\s+/u).filter(Boolean).join('\u0000');
}
