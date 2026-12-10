import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

test('the weekly stale-program workflow is pinned and does not send mail by itself', () => {
  const workflow = readFileSync(
    path.join(repoRoot, '.github/workflows/stale-rebate-alert.yml'),
    'utf8',
  );
  assert.match(workflow, /cron: '0 13 \* \* 1'/);
  assert.match(workflow, /scripts\/stale-program-alert.ts/);
  assert.match(workflow, /ADMIN_ALERT_EMAIL/);
  assert.match(workflow, /actions\/checkout@11bd71901bbe5b1630ceea73d27597364c9af683/);
  assert.match(workflow, /pnpm\/action-setup@a7487c7e89a18df4991f7f222e4898a00d66ddda/);
  assert.match(workflow, /corepack pnpm install --frozen-lockfile/);
  assert.equal(workflow.includes('sk_live'), false);
  assert.equal(workflow.includes('service_role'), false);
  assert.equal(workflow.includes('smtp'), false);
});

test('the keep-alive workflow uses read-only health GETs every 6 hours', () => {
  const workflow = readFileSync(
    path.join(repoRoot, '.github/workflows/supabase-keep-alive.yml'),
    'utf8',
  );
  assert.match(workflow, /cron: '0 \*\/6 \* \* \*'/);
  assert.match(workflow, /EXPO_PUBLIC_SUPABASE_URL/);
  assert.match(workflow, /EXPO_PUBLIC_SUPABASE_ANON_KEY/);
  assert.match(workflow, /auth\/v1\/health/);
  assert.match(workflow, /functions\/v1\/health/);
  assert.match(workflow, /curl --fail --silent --show-error/);
  assert.doesNotMatch(workflow, /service_role/);
  assert.doesNotMatch(workflow, /STRIPE|REVENUECAT|RESEND/);
  assert.doesNotMatch(workflow, /-X POST|--request POST|-X PATCH|--request PATCH/);
});
