import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { entitlementFromUnlockedAt } from './entitlement.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

test('web and mobile readers share one unlocked_at value', () => {
  const locked = entitlementFromUnlockedAt(null);
  const web = entitlementFromUnlockedAt('2026-11-25T12:00:00.000Z');
  const mobile = entitlementFromUnlockedAt(web.unlockedAt);
  assert.equal(locked.unlocked, false);
  assert.equal(web.unlocked, true);
  assert.equal(mobile.unlocked, true);
  assert.equal(web.unlockedAt, mobile.unlockedAt);
  assert.deepEqual(entitlementFromUnlockedAt(''), locked);
});

test('the plan screen and the payment result both read that helper', () => {
  const plan = readFileSync(
    path.join(repoRoot, 'apps/mobile/src/features/plan/load-plan.ts'),
    'utf8',
  );
  const result = readFileSync(
    path.join(repoRoot, 'apps/mobile/src/app/(app)/plan/payment-result.tsx'),
    'utf8',
  );
  assert.match(plan, /entitlementFromUnlockedAt/);
  assert.match(result, /entitlementFromUnlockedAt/);
});
