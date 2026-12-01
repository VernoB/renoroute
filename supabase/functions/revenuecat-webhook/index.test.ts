import { handleRevenueCatWebhook, type IntentClaim, type IntentLookup } from './index.ts';
import { type UnlockStore } from '../_shared/payment-event.ts';
import { type PlanOutput } from '../../../packages/shared/src/ai/plan.ts';

const secret = 'rc_test_auth';
const owner = '11111111-1111-4111-8111-111111111111';
const plan = '22222222-2222-4222-8222-222222222222';
const now = '2026-10-23T16:00:00.000Z';
const allowed = new Set(['SANDBOX', 'PRODUCTION']);

const otherPlan = '33333333-3333-4333-8333-333333333333';
const product = 'renoroute_plan_standard';
const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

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

function trackingStore(planIds: readonly string[], failFirstWrite = false): UnlockStore & {
  unlocked: Map<string, string | null>;
  applied: string[];
} {
  const unlocked = new Map<string, string | null>();
  const applied: string[] = [];
  let fail = failFirstWrite;
  return {
    unlocked,
    applied,
    async eventAlreadyApplied(_provider, eventId) {
      return applied.includes(eventId);
    },
    async loadPlan(planId, ownerId) {
      if (ownerId !== owner || !planIds.includes(planId)) {
        return null;
      }
      return {
        id: planId,
        ownerId: owner,
        unlockedAt: unlocked.get(planId) ?? null,
        content: preview,
        items: [],
      };
    },
    async upsertPayment(input) {
      if (fail) {
        fail = false;
        throw new Error('db down');
      }
      applied.push(input.event.eventId);
      return {
        id: 'pay-1',
        planId: input.event.planId,
        ownerId: owner,
        providerEventId: input.event.eventId,
        status: input.status,
      };
    },
    async writeUnlock(input) {
      unlocked.set(input.planId, input.unlockedAt);
    },
  };
}

type IntentRow = {
  id: string;
  planId: string;
  ownerId: string;
  productCode: string;
  createdAt: string;
  consumedAt: string | null;
  closedAt: string | null;
  eventId: string | null;
  transactionId: string | null;
};

function openRow(id: string, planId: string, createdAt: string): IntentRow {
  return {
    id,
    planId,
    ownerId: owner,
    productCode: product,
    createdAt,
    consumedAt: null,
    closedAt: null,
    eventId: null,
    transactionId: null,
  };
}

/** Mirrors claim_store_purchase_intent: replay, then newest open row with skip-locked. */
function intentBook(initial: IntentRow[]): IntentLookup & { rows: IntentRow[] } {
  const rows = initial.map((row) => ({ ...row }));
  const locked = new Set<string>();
  return {
    rows,
    async claim(input: IntentClaim) {
      const replay = rows.find(
        (row) =>
          row.eventId === input.eventId ||
          (input.transactionId !== null && row.transactionId === input.transactionId),
      );
      if (replay) {
        return replay.planId;
      }
      const cutoff = Date.parse(now) - sevenDaysMs;
      const target = rows
        .filter(
          (row) =>
            row.ownerId === input.ownerId &&
            row.productCode === input.productCode &&
            row.consumedAt === null &&
            row.closedAt === null &&
            Date.parse(row.createdAt) >= cutoff &&
            !locked.has(row.id),
        )
        .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))[0];
      if (!target) {
        return null;
      }
      locked.add(target.id);
      await Promise.resolve();
      target.consumedAt = now;
      target.eventId = input.eventId;
      target.transactionId = input.transactionId;
      locked.delete(target.id);
      return target.planId;
    },
    async planForTransaction(transactionId) {
      const row = rows.find((item) => item.transactionId === transactionId);
      return row?.planId ?? null;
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
      product_id: product,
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
    intents: options.intents ?? intentBook([openRow('intent-1', plan, '2026-10-23T15:00:00.000Z')]),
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

Deno.test('revenuecat-webhook grants once from the newest open intent and replays the same event', async () => {
  const applied: string[] = [];
  const lookup = intentBook([
    openRow('older', plan, '2026-10-22T12:00:00.000Z'),
    openRow('newer', plan, '2026-10-23T15:00:00.000Z'),
  ]);
  const first = await handle(event('NON_RENEWING_PURCHASE'), {
    store: unlockStore(applied),
    intents: lookup,
  });
  const claimed = lookup.rows.find((row) => row.eventId === 'evt-1');
  if (!first.ok || first.replayed || claimed?.id !== 'newer') {
    throw new Error('first purchase should claim the newest open intent');
  }
  const replay = await handle(event('NON_RENEWING_PURCHASE'), {
    store: unlockStore(applied),
    intents: lookup,
  });
  if (!replay.ok || !replay.replayed || lookup.rows.filter((row) => row.eventId === 'evt-1').length !== 1) {
    throw new Error('replay should be idempotent');
  }
});

Deno.test('revenuecat-webhook grants INITIAL_PURCHASE from the plan_id hint when no intent exists', async () => {
  const result = await handle(event('INITIAL_PURCHASE'), { intents: intentBook([]) });
  if (!result.ok || result.ignored) {
    throw new Error('hint should unlock');
  }
});

Deno.test('revenuecat-webhook prefers the newest open intent over an older row and a plan hint', async () => {
  const store = trackingStore([plan, otherPlan]);
  const result = await handle(
    event('INITIAL_PURCHASE', { subscriber_attributes: { plan_id: { value: plan } } }),
    {
      store,
      intents: intentBook([
        openRow('older', plan, '2026-10-22T12:00:00.000Z'),
        openRow('newer', otherPlan, '2026-10-23T15:00:00.000Z'),
      ]),
    },
  );
  if (!result.ok || result.ignored || store.unlocked.get(otherPlan) !== now || store.unlocked.has(plan)) {
    throw new Error('newest intent plan should win');
  }
});

Deno.test('revenuecat-webhook revokes a support cancellation and ignores other cancellations', async () => {
  const book = intentBook([
    {
      ...openRow('intent-1', plan, '2026-10-23T15:00:00.000Z'),
      consumedAt: now,
      eventId: 'evt-purchase',
      transactionId: 'txn-1',
    },
  ]);
  const refund = await handle(event('CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' }), {
    intents: book,
  });
  const unsubscribe = await handle(event('CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' }));
  const missing = await handle(
    event('CANCELLATION', {
      id: 'evt-missing',
      cancel_reason: 'CUSTOMER_SUPPORT',
      transaction_id: 'txn-missing',
      subscriber_attributes: { plan_id: { value: plan } },
    }),
    { intents: book },
  );
  if (!refund.ok || refund.ignored || !unsubscribe.ok || unsubscribe.ignored || !missing.ignored) {
    throw new Error('only a customer-support cancellation for a known transaction revokes');
  }
});

Deno.test('revenuecat-webhook ignores subscription lifecycle events for one-time plans', async () => {
  for (const type of ['RENEWAL', 'UNCANCELLATION', 'EXPIRATION', 'TEST', 'BILLING_ISSUE']) {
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
    { intents: intentBook([]) },
  );
  const sandboxOnly = await handle(event('INITIAL_PURCHASE', { environment: 'PRODUCTION' }), {
    allowed: new Set(['SANDBOX']),
  });
  const missingPlan = await handle(event('INITIAL_PURCHASE', { subscriber_attributes: {} }), {
    intents: intentBook([]),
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

Deno.test('revenuecat-webhook refunds the first purchase and keeps the second plan', async () => {
  const store = trackingStore([plan, otherPlan]);
  const book = intentBook([openRow('first', plan, '2026-10-22T12:00:00.000Z')]);
  const first = await handle(
    event('NON_RENEWING_PURCHASE', { id: 'evt-buy-1', transaction_id: 'txn-1' }),
    { store, intents: book },
  );
  book.rows.push(openRow('second', otherPlan, '2026-10-23T15:00:00.000Z'));
  const second = await handle(
    event('NON_RENEWING_PURCHASE', { id: 'evt-buy-2', transaction_id: 'txn-2' }),
    { store, intents: book },
  );
  const refund = await handle(
    event('CANCELLATION', {
      id: 'evt-refund-1',
      cancel_reason: 'CUSTOMER_SUPPORT',
      transaction_id: 'refund-of-1',
      original_transaction_id: 'txn-1',
      subscriber_attributes: { plan_id: { value: otherPlan } },
    }),
    { store, intents: book },
  );
  if (
    !first.ok ||
    !second.ok ||
    !refund.ok ||
    refund.ignored ||
    store.unlocked.get(plan) !== null ||
    store.unlocked.get(otherPlan) !== now
  ) {
    throw new Error('the refund must follow the first store transaction');
  }
});

Deno.test('revenuecat-webhook ignores a closed intent and grants the later plan', async () => {
  const store = trackingStore([plan, otherPlan]);
  const book = intentBook([
    {
      ...openRow('closed', plan, '2026-10-22T12:00:00.000Z'),
      closedAt: '2026-10-22T12:05:00.000Z',
    },
    {
      ...openRow('stale', plan, '2026-10-01T12:00:00.000Z'),
    },
    openRow('current', otherPlan, '2026-10-23T15:00:00.000Z'),
  ]);
  const result = await handle(
    event('NON_RENEWING_PURCHASE', {
      id: 'evt-current',
      transaction_id: 'txn-current',
      subscriber_attributes: { plan_id: { value: plan } },
    }),
    { store, intents: book },
  );
  const claimed = book.rows.find((row) => row.eventId === 'evt-current');
  const staleOnly = await handle(
    event('NON_RENEWING_PURCHASE', {
      id: 'evt-stale',
      transaction_id: 'txn-stale',
      subscriber_attributes: {},
    }),
    {
      store,
      intents: intentBook([openRow('stale', plan, '2026-10-01T12:00:00.000Z')]),
    },
  );
  if (
    !result.ok ||
    result.ignored ||
    claimed?.id !== 'current' ||
    store.unlocked.get(otherPlan) !== now ||
    !staleOnly.ignored
  ) {
    throw new Error('a closed or stale intent must not receive the purchase');
  }
});

Deno.test('revenuecat-webhook applies a grant after a crash between claim and apply', async () => {
  const store = trackingStore([plan, otherPlan], true);
  const book = intentBook([openRow('claimed', plan, '2026-10-22T12:00:00.000Z')]);
  const crashed = await handle(
    event('NON_RENEWING_PURCHASE', { id: 'evt-crash', transaction_id: 'txn-crash' }),
    { store, intents: book },
  );
  book.rows.push(openRow('later', otherPlan, '2026-10-23T15:30:00.000Z'));
  const retried = await handle(
    event('NON_RENEWING_PURCHASE', { id: 'evt-crash', transaction_id: 'txn-crash' }),
    { store, intents: book },
  );
  if (
    crashed.status !== 500 ||
    !retried.ok ||
    retried.replayed ||
    store.applied.length !== 1 ||
    store.unlocked.get(plan) !== now ||
    store.unlocked.has(otherPlan) ||
    book.rows.find((row) => row.id === 'later')?.consumedAt !== null
  ) {
    throw new Error('the retry must finish the claimed plan');
  }
});

Deno.test('revenuecat-webhook concurrent claims take different open intents', async () => {
  const store = trackingStore([plan, otherPlan]);
  const book = intentBook([
    openRow('older', plan, '2026-10-22T12:00:00.000Z'),
    openRow('newer', otherPlan, '2026-10-23T15:00:00.000Z'),
  ]);
  const [first, second] = await Promise.all([
    handle(
      event('NON_RENEWING_PURCHASE', {
        id: 'evt-a',
        transaction_id: 'txn-a',
        subscriber_attributes: {},
      }),
      { store, intents: book },
    ),
    handle(
      event('NON_RENEWING_PURCHASE', {
        id: 'evt-b',
        transaction_id: 'txn-b',
        subscriber_attributes: {},
      }),
      { store, intents: book },
    ),
  ]);
  const claimedPlans = book.rows
    .filter((row) => row.consumedAt !== null)
    .map((row) => row.planId)
    .sort();
  if (
    !first.ok ||
    first.ignored ||
    !second.ok ||
    second.ignored ||
    claimedPlans.join() !== [otherPlan, plan].sort().join() ||
    new Set(book.rows.map((row) => row.eventId)).size !== 2
  ) {
    throw new Error('two claims must not consume the same intent');
  }
});

Deno.test('revenuecat-webhook re-grants the plan from the refunded transaction', async () => {
  const store = trackingStore([plan, otherPlan]);
  const book = intentBook([
    {
      ...openRow('first', plan, '2026-10-22T12:00:00.000Z'),
      consumedAt: now,
      eventId: 'evt-buy-1',
      transactionId: 'txn-1',
    },
    {
      ...openRow('second', otherPlan, '2026-10-23T15:00:00.000Z'),
      consumedAt: now,
      eventId: 'evt-buy-2',
      transactionId: 'txn-2',
    },
  ]);
  store.unlocked.set(otherPlan, now);
  const restored = await handle(
    event('REFUND_REVERSED', {
      id: 'evt-reverse-1',
      transaction_id: 'txn-1',
      subscriber_attributes: { plan_id: { value: otherPlan } },
    }),
    { store, intents: book },
  );
  if (!restored.ok || restored.ignored || store.unlocked.get(plan) !== now) {
    throw new Error('refund reversal must re-grant the transaction plan');
  }
});
