import { headers } from 'next/headers';

const apiBase =
  process.env.API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  'http://127.0.0.1:3001/api/v1';

/** Returns null only for 404. Other failures throw, so they are not shown as missing data. */
export async function apiGet<T>(path: string): Promise<T | null> {
  // Without the visitor's address, all visitors would share one rate limit.
  const visitor = (await headers()).get('x-forwarded-for');
  const response = await fetch(`${apiBase}${path}`, {
    cache: 'no-store',
    ...(visitor ? { headers: { 'x-forwarded-for': visitor } } : {}),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API responded with ${response.status}.`);
  return (await response.json()) as T;
}
