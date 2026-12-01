import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('payment function JWT', () => {
  it('lets Stripe and RevenueCat call without a user JWT and keeps checkout authenticated', () => {
    const config = readFileSync(path.join(repoRoot, 'supabase/config.toml'), 'utf8');
    assert.match(config, /\[functions\.send-email\]\s+verify_jwt = false/);
    assert.match(config, /\[functions\.stripe-webhook\]\s+verify_jwt = false/);
    assert.match(config, /\[functions\.revenuecat-webhook\]\s+verify_jwt = false/);
    assert.match(config, /\[functions\.start-store-purchase\]\s+verify_jwt = true/);
    assert.match(config, /\[functions\.create-checkout-session\]\s+verify_jwt = true/);
  });
});
