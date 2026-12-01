import { handleRevenueCatWebhook, type IntentLookup, type PurchaseIntent } from './index.ts';
import { type UnlockStore } from '../_shared/payment-event.ts';
import { type PlanOutput } from '../../../packages/shared/src/ai/plan.ts';

const secret = 'rc_test_auth';
const owner = '11111111-1111-4111-8111-111111111111';
const plan = '22222222-2222-4222-8222-222222222222';
const now = '2026-10-23T16:00:00.000Z';
const allowed = new Set(['SANDBOX', 'PRODUCTION']);

const preview: PlanOutput = {
  schema_version: 1,
  summary: { fr: 'Aperçu', en: 'Preview' },
  items: [],
  caveats: { fr: [], en: [] },
  missing_info: [],
};

function unlockStore(applied: string[] = [], throwOnApply = false): UnlockStore {
  return {
    async eventAlreadyApplied(_provider, eventId) {
      return applied.includes(eventId);
    },
    async loadPlan(planId, ownerId) {
      if (planId !== plan || ownerId !== owner) {
        return null;
      }
      return {
        id: plan,
        ownerId: owner,
        unlockedAt: null,
        content: preview,
        items: [],
      };
    },
    async upsertPayment(input) {
      if (throwOnApply) {
        throw new Error('db down');
      }
      applied.push(input.event.eventId);
      return {
        id: 'pay-1',
        planId: plan,
        ownerId: owner,
        providerEventId: input.event.eventId,
        status: input.status,
      };
    },
    async writeUnlock() {
      if (throwOnApply) {
        throw new Error('db down');
      }
    },
  };
}

function intents(open: PurchaseIntent | null = null): IntentLookup & { consumed: string[] } {
  const consumed: string[] = [];
  let current = open;
  return {
    consumed,
    async oldestOpen() {
      return current;
    },
    async latestConsumed() {
      return current && consumed.length > 0 ? current : null;
    },
    async consume(id) {
      consumed.push(id);
      current = null;
    },
  };
}

function event(
  type: string,
  extra: Record<string, unknown> = {},
): { event: Record<string, unknown> } {
  return {
    event: {
      id: 'evt-1',
      type,
      environment: 'SANDBOX',
      app_user_id: owner,
      product_id: 'renoroute_plan_standard',
      transaction_id: 'txn-1',
      subscriber_attributes: { plan_id: { value: plan } },
      ...extra,
    },
  };
}

async function handle(
  payload: unknown,
  options: {
    auth?: string | null;
    store?: UnlockStore;
    intents?: IntentLookup;
    allowed?: Set<string>;
    log?: (message: string) => void;
  } = {},
) {
  return handleRevenueCatWebhook({
    payload,
    authHeader: options.auth === undefined ? `Bearer ${secret}` : options.auth,
    secret,
    store: options.store ?? unlockStore(),
    intents: options.intents ?? intents({ id: 'intent-1', planId: plan, ownerId: owner, productCode: 'renoroute_plan_standard' }),
    allowedEnvironments: options.allowed ?? allowed,
    nowIso: now,
    log: options.log,
  });
}

Deno.test('revenuecat-webhook returns 401 without a matching authorization header', async () => {
  const missing = await handle(event('INITIAL_PURCHASE'), { auth: null });
  const wrong = await handle(event('INITIAL_PURCHASE'), { auth: 'Bearer other' });
  if (missing.status !== 401 || wrong.status !== 401) {
    throw new Error('auth must be 401');
  }
});

Deno.test('revenuecat-webhook grants once from the open intent and replays the same event', async () => {
  const applied: string[] = [];
  const lookup = intents({
    id: 'intent-1',
    planId: plan,
    ownerId: owner,
    productCode: 'renoroute_plan_standard',
  });
  const first = await handle(event('NON_RENEWING_PURCHASE'), {
    store: unlockStore(applied),
    intents: lookup,
  });
  if (!first.ok || first.replayed || lookup.consumed.length !== 1) {
    throw new Error('first purchase should unlock and consume the intent');
  }
  const replay = await handle(event('NON_RENEWING_PURCHASE'), {
    store: unlockStore(applied),
    intents: lookup,
  });
  if (!replay.ok || !replay.replayed) {
    throw new Error('replay should be idempotent');
  }
});

Deno.test('revenuecat-webhook grants INITIAL_PURCHASE from the plan_id hint when no intent exists', async () => {
  const result = await handle(event('INITIAL_PURCHASE'), { intents: intents(null) });
  if (!result.ok || result.ignored) {
    throw new Error('hint should unlock');
  }
});

Deno.test('revenuecat-webhook prefers the oldest intent over a different plan hint', async () => {
  const otherPlan = '33333333-3333-4333-8333-333333333333';
  const applied: string[] = [];
  const store = unlockStore(applied);
  const original = store.loadPlan.bind(store);
  store.loadPlan = async (planId, ownerId) => {
    if (planId === otherPlan) {
      return null;
    }
    return original(planId, ownerId);
  };
  const result = await handle(
    event('INITIAL_PURCHASE', { subscriber_attributes: { plan_id: { value: otherPlan } } }),
    {
      store,
      intents: intents({
        id: 'intent-1',
        planId: plan,
        ownerId: owner,
        productCode: 'renoroute_plan_standard',
      }),
    },
  );
  if (!result.ok || result.ignored) {
    throw new Error('intent plan should win');
  }
});

Deno.test('revenuecat-webhook revokes a support cancellation and ignores other cancellations', async () => {
  const refund = await handle(
    event('CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' }),
    {
      intents: intents({
        id: 'intent-1',
        planId: plan,
        ownerId: owner,
        productCode: 'renoroute_plan_standard',
      }),
    },
  );
  const unsubscribe = await handle(event('CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' }));
  if (!refund.ok || refund.ignored || !unsubscribe.ok || unsubscribe.ignored) {
    throw new Error('only customer-support cancellation revokes');
  }
});

Deno.test('revenuecat-webhook ignores subscription lifecycle events for one-time plans', async () => {
  for (const type of ['RENEWAL', 'UNCANCELLATION', 'REFUND_REVERSED', 'EXPIRATION', 'TEST', 'BILLING_ISSUE']) {
    const result = await handle(event(type));
    if (!result.ok || result.status !== 200 || result.ignored) {
      throw new Error(`${type} should be a 200 no-op`);
    }
  }
});

Deno.test('revenuecat-webhook ignores a transfer without logging ids', async () => {
  const lines: string[] = [];
  const result = await handle(
    event('TRANSFER', {
      transferred_from: [owner],
      transferred_to: ['44444444-4444-4444-8444-444444444444'],
    }),
    { log: (message) => lines.push(message) },
  );
  if (!result.ok || !result.ignored || lines.join(' ').includes(owner)) {
    throw new Error('transfer should be ignored without ids');
  }
});

Deno.test('revenuecat-webhook ignores an anonymous id and accepts an alias uuid', async () => {
  const lines: string[] = [];
  const anonymous = await handle(
    event('INITIAL_PURCHASE', { app_user_id: '$RCAnonymousID:secret', original_app_user_id: '$RCAnonymousID:other' }),
    { log: (message) => lines.push(message) },
  );
  if (!anonymous.ignored || lines.join(' ').includes('secret')) {
    throw new Error('anonymous id must be ignored without the id');
  }
  const alias = await handle(
    event('INITIAL_PURCHASE', {
      app_user_id: '$RCAnonymousID:secret',
      aliases: [owner],
    }),
  );
  if (!alias.ok || alias.ignored) {
    throw new Error('alias uuid should be accepted');
  }
});

Deno.test('revenuecat-webhook ignores an unknown product, a foreign plan, and a disallowed environment', async () => {
  const unknown = await handle(event('INITIAL_PURCHASE', { product_id: 'lifetime' }));
  const foreignOwner = '55555555-5555-4555-8555-555555555555';
  const foreign = await handle(
    event('INITIAL_PURCHASE', {
      app_user_id: foreignOwner,
      subscriber_attributes: { plan_id: { value: plan } },
    }),
    { intents: intents(null) },
  );
  const sandboxOnly = await handle(event('INITIAL_PURCHASE', { environment: 'PRODUCTION' }), {
    allowed: new Set(['SANDBOX']),
  });
  const missingPlan = await handle(event('INITIAL_PURCHASE', { subscriber_attributes: {} }), {
    intents: intents(null),
  });
  if (!unknown.ignored || !sandboxOnly.ignored || !foreign.ignored || !missingPlan.ignored) {
    throw new Error('permanent mismatches should be ignored');
  }
});

Deno.test('revenuecat-webhook returns 500 when the database throws', async () => {
  const result = await handle(event('INITIAL_PURCHASE'), { store: unlockStore([], true) });
  if (result.status !== 500) {
    throw new Error(`expected 500, got ${result.status}`);
  }
});
