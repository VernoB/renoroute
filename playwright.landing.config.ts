import { defineConfig, devices } from '@playwright/test';

const port = 4173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'e2e',
  testMatch: /landing-smoke\.spec\.ts/,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'landing',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node --experimental-strip-types scripts/serve-landing.ts',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
