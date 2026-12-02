import { handleRevenueCatWebhook, type CreditPackLedger, type IntentLookup } from './index.ts';
import { type UnlockStore } from '../_shared/payment-event.ts';

const secret = 'rc_test_auth';
const owner = '11111111-1111-4111-8111-111111111111';
const now = '2026-12-02T12:00:00.000Z';

function ledger(): CreditPackLedger & { grants: number[]; revokes: string[] } {
  const grants: number[] = [];
  const revokes: string[] = [];
  const keys = new Set<string>();
  return {
    grants,
    revokes,
    async product() {
      return { credits: 10, isActive: false };
    },
    async grant(input) {
      if (keys.has(input.key)) {
        return { applied: false };
      }
      keys.add(input.key);
      grants.push(input.amount);
      return { applied: true };
    },
    async revoke(input) {
      revokes.push(input.revokeKey);
      return { applied: true };
    },
    async regrant() {
      return { applied: true };
    },
  };
}

const store = {
  async eventAlreadyApplied() {
    return false;
  },
  async loadPlan() {
    return null;
  },
  async upsertPayment() {
    throw new Error('plan path');
  },
  async writeUnlock() {
    throw new Error('plan path');
  },
} as unknown as UnlockStore;

const intents: IntentLookup = {
  async claim() {
    return null;
  },
  async planForTransaction() {
    return null;
  },
};

function event(body: Record<string, unknown>) {
  return handleRevenueCatWebhook({
    payload: { event: { id: 'evt', environment: 'SANDBOX', ...body } },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['SANDBOX']),
    nowIso: now,
    credits: ledger(),
  });
}

Deno.test('a credit pack grant uses quantity and ignores the inactive flag', async () => {
  const credits = ledger();
  const result = await handleRevenueCatWebhook({
    payload: {
      event: {
        id: 'evt-1',
        type: 'NON_RENEWING_PURCHASE',
        environment: 'SANDBOX',
        app_user_id: owner,
        product_id: 'renoroute_credits_10',
        transaction_id: 'txn-1',
        quantity: 2,
      },
    },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['SANDBOX']),
    nowIso: now,
    credits,
  });
  if (!result.ok || credits.grants[0] !== 20) {
    throw new Error(`expected 20 credits, got ${credits.grants.join(',')}`);
  }
});

Deno.test('replaying a credit transaction does not grant again', async () => {
  const credits = ledger();
  const input = {
    payload: {
      event: {
        id: 'evt-2',
        type: 'INITIAL_PURCHASE',
        environment: 'SANDBOX',
        app_user_id: owner,
        product_id: 'renoroute_credits_30',
        transaction_id: 'txn-2',
      },
    },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['SANDBOX']),
    nowIso: now,
    credits,
  };
  await handleRevenueCatWebhook(input);
  const replay = await handleRevenueCatWebhook(input);
  if (!replay.replayed || credits.grants.length !== 1) {
    throw new Error('expected a replay');
  }
});

Deno.test('customer support and a negative price both revoke credit packs', async () => {
  for (const extra of [{ cancel_reason: 'CUSTOMER_SUPPORT' }, { price: -4.99 }]) {
    const credits = ledger();
    const result = await handleRevenueCatWebhook({
      payload: {
        event: {
          id: `cancel-${JSON.stringify(extra)}`,
          type: 'CANCELLATION',
          environment: 'PRODUCTION',
          app_user_id: owner,
          product_id: 'renoroute_credits_10',
          transaction_id: 'txn-r',
          original_transaction_id: 'txn-1',
          ...extra,
        },
      },
      authHeader: secret,
      secret,
      store,
      intents,
      allowedEnvironments: new Set(['PRODUCTION']),
      nowIso: now,
      credits,
    });
    if (!result.ok || credits.revokes.length !== 1) {
      throw new Error('expected a revoke');
    }
  }
});

Deno.test('anonymous credit customers are ignored', async () => {
  const result = await event({
    type: 'NON_RENEWING_PURCHASE',
    app_user_id: '$RCAnonymousID:abc',
    product_id: 'renoroute_credits_10',
  });
  if (!result.ignored) {
    throw new Error('expected ignored');
  }
});

Deno.test('plan products still ignore a negative price cancellation', async () => {
  const result = await handleRevenueCatWebhook({
    payload: {
      event: {
        id: 'plan-cancel',
        type: 'CANCELLATION',
        environment: 'SANDBOX',
        app_user_id: owner,
        product_id: 'renoroute_plan_standard',
        price: -49,
        cancel_reason: 'UNSUBSCRIBE',
      },
    },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['SANDBOX']),
    nowIso: now,
    credits: ledger(),
  });
  if (!result.ok || result.ignored) {
    throw new Error('plan cancellation without customer support stays a quiet 200');
  }
});

Deno.test('SANDBOX is ignored when only PRODUCTION is allowed', async () => {
  const credits = ledger();
  const result = await handleRevenueCatWebhook({
    payload: {
      event: {
        id: 'sandbox-block',
        type: 'NON_RENEWING_PURCHASE',
        environment: 'SANDBOX',
        app_user_id: owner,
        product_id: 'renoroute_credits_10',
        transaction_id: 'txn-sandbox',
        quantity: 1,
      },
    },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['PRODUCTION']),
    nowIso: now,
    credits,
  });
  if (!result.ok || !result.ignored || credits.grants.length !== 0) {
    throw new Error('sandbox must be ignored when PRODUCTION-only');
  }
});

Deno.test('revoke_unmatched returns 200 without throwing', async () => {
  const credits = ledger();
  const result = await handleRevenueCatWebhook({
    payload: {
      event: {
        id: 'revoke-miss',
        type: 'CANCELLATION',
        environment: 'PRODUCTION',
        app_user_id: owner,
        product_id: 'renoroute_credits_10',
        transaction_id: 'txn-unknown',
        original_transaction_id: 'txn-unknown-orig',
        cancel_reason: 'CUSTOMER_SUPPORT',
        price: -4.99,
      },
    },
    authHeader: secret,
    secret,
    store,
    intents,
    allowedEnvironments: new Set(['PRODUCTION']),
    nowIso: now,
    credits,
  });
  if (!result.ok || result.status !== 200) {
    throw new Error('unmatched revoke must stay a quiet 200');
  }
});
