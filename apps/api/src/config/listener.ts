import { portSchema } from '@marsoj/validation';

export function getApiPort(value = process.env.API_PORT ?? '3001'): number {
  const result = portSchema.safeParse(value);

  if (!result.success) {
    throw new Error('API_PORT must be an integer between 1 and 65535.');
  }

  return result.data;
}
