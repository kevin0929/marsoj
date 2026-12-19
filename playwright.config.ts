import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node tests/e2e/mock-api-server.cjs',
      url: 'http://127.0.0.1:3102/api/v1/health',
      timeout: 10_000,
      reuseExistingServer: !process.env.CI,
      env: { MOCK_API_PORT: '3102' },
    },
    {
      command:
        'pnpm --filter @marsoj/web exec next dev --hostname 127.0.0.1 --port 3100',
      url: baseURL,
      timeout: 60_000,
      env: {
        API_BASE_URL: 'http://127.0.0.1:3102/api/v1',
        NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:3102/api/v1',
        NEXT_DIST_DIR: '.next-e2e',
      },
    },
  ],
});
