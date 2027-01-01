export function getWebOrigins(value = process.env.WEB_ORIGIN): string[] {
  return (value ?? 'http://127.0.0.1:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
