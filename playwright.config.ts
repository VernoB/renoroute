import { spawnSync } from 'node:child_process';

import { defineConfig, devices } from '@playwright/test';

const port = 8081;
const parityPort = 8091;
const baseURL = `http://127.0.0.1:${port}`;
const parityURL = `http://127.0.0.1:${parityPort}`;

function localSupabase(): { url: string; anon: string; service: string } | null {
  const probe = spawnSync('corepack pnpm exec supabase status -o env', {
    encoding: 'utf8',
    cwd: process.cwd(),
    timeout: 30_000,
    shell: true,
  });
  if (probe.status !== 0) {
    return null;
  }
  const values = new Map<string, string>();
  for (const line of (probe.stdout ?? '').split(/\r?\n/)) {
    const match = /^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=(?:"([^"]*)"|(\S+))$/.exec(line.trim());
    if (!match) {
      continue;
    }
    values.set(match[1] ?? '', match[2] ?? match[3] ?? '');
  }
  const url = values.get('API_URL') ?? '';
  const anon = values.get('ANON_KEY') ?? '';
  const service = values.get('SERVICE_ROLE_KEY') ?? '';
  if (!url.startsWith('http://127.0.0.1:') || !anon || !service) {
    return null;
  }
  return { url, anon, service };
}

const local = localSupabase();
if (local) {
  process.env.PARITY_READY = '1';
  process.env.PARITY_SUPABASE_URL = local.url;
  process.env.PARITY_ANON_KEY = local.anon;
  process.env.PARITY_SERVICE_ROLE_KEY = local.service;
}

const skipServer = `node -e "require('http').createServer((req,res)=>{res.writeHead(200);res.end('skip');}).listen(${parityPort},'127.0.0.1')"`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL,
    locale: 'en-CA',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /web-parity|landing-smoke/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'parity',
      testMatch: /web-parity/,
      use: { ...devices['Desktop Chrome'], baseURL: parityURL },
    },
  ],
  webServer: [
    {
      command: 'node --experimental-strip-types scripts/serve-web-export.ts',
      url: `${baseURL}/app/`,
      reuseExistingServer: false,
      timeout: 600_000,
      env: {
        ...process.env,
        CI: '1',
        EXPO_NO_TELEMETRY: '1',
        BROWSER: 'none',
      },
    },
    {
      command: local
        ? `corepack pnpm --filter @renoroute/mobile exec expo start --web --port ${parityPort} --non-interactive`
        : skipServer,
      url: parityURL,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...process.env,
        CI: '1',
        EXPO_NO_TELEMETRY: '1',
        BROWSER: 'none',
        EXPO_PUBLIC_APP_ENV: 'local',
        EXPO_PUBLIC_E2E: '0',
        EXPO_PUBLIC_SUPABASE_URL: local?.url ?? 'http://127.0.0.1:54321',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: local?.anon ?? 'replace-e2e',
        // Parity mocks Stripe Checkout in the browser; production stays off
        // until the server has a test key (see .env.example).
        EXPO_PUBLIC_STRIPE_CHECKOUT_ENABLED: '1',
      },
    },
  ],
});
