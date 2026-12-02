import { isCreditPackCode } from '../../../packages/shared/src/credits/codes.ts';
import { resolvePlanProduct } from '../../../packages/shared/src/payments/products.ts';
import { type PaymentEvent } from '../../../packages/shared/src/payments/unlock.ts';

import { applyPaymentEvent, verifyRevenueCatAuth, type UnlockStore } from '../_shared/payment-event.ts';

export { verifyRevenueCatAuth };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const GRANT_TYPES = new Set(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE']);

export type IntentClaim = {
  ownerId: string;
  productCode: string;
  eventId: string;
  transactionId: string | null;
};

export type IntentLookup = {
  /** Newest open intent for this owner and product, or the plan already claimed by this event. */
  claim: (input: IntentClaim) => Promise<string | null>;
  /** Plan already consumed for this store transaction. Never "latest for the product". */
  planForTransaction: (transactionId: string) => Promise<string | null>;
};

export type CreditPackLedger = {
  product: (code: string) => Promise<{ credits: number; isActive: boolean } | null>;
  grant: (input: {
    ownerId: string;
    amount: number;
    key: string;
    providerRef: string;
    productCode: string;
  }) => Promise<{ applied: boolean }>;
  revoke: (input: { originalKey: string; revokeKey: string }) => Promise<{ applied: boolean }>;
  regrant: (input: {
    ownerId: string;
    originalKey: string;
    key: string;
    providerRef: string;
    productCode: string;
  }) => Promise<{ applied: boolean }>;
};

export type WebhookResult = {
  ok: boolean;
  status: number;
  replayed?: boolean;
  ignored?: boolean;
};

type RevenueCatAction = 'grant' | 'revoke' | 'regrant' | 'ignore' | 'transfer';

export function allowedEnvironments(raw: string | undefined): Set<string> {
  const value = raw && raw.trim().length > 0 ? raw : 'SANDBOX,PRODUCTION';
  return new Set(
    value
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0),
  );
}

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

function attributeValue(attributes: unknown, key: string): string {
  if (!attributes || typeof attributes !== 'object') {
    return '';
  }
  const row = (attributes as Record<string, unknown>)[key];
  if (typeof row === 'string') {
    return row;
  }
  if (row && typeof row === 'object' && 'value' in row && typeof row.value === 'string') {
    return row.value;
  }
  return '';
}

export function classifyRevenueCatEvent(event: {
  type: string;
  cancel_reason?: unknown;
}): RevenueCatAction {
  if (GRANT_TYPES.has(event.type)) {
    return 'grant';
  }
  if (event.type === 'CANCELLATION') {
    return event.cancel_reason === 'CUSTOMER_SUPPORT' ? 'revoke' : 'ignore';
  }
  if (event.type === 'REFUND_REVERSED') {
    return 'regrant';
  }
  if (event.type === 'TRANSFER') {
    return 'transfer';
  }
  return 'ignore';
}

/** Credit packs also treat a negative price as a refund. Plan events keep classifyRevenueCatEvent. */
export function classifyCreditPackEvent(event: {
  type: string;
  cancel_reason?: unknown;
  price?: unknown;
  price_in_purchased_currency?: unknown;
}): RevenueCatAction {
  if (GRANT_TYPES.has(event.type)) {
    return 'grant';
  }
  if (event.type === 'REFUND_REVERSED') {
    return 'regrant';
  }
  if (event.type === 'CANCELLATION') {
    const price = typeof event.price === 'number' ? event.price : null;
    const purchased =
      typeof event.price_in_purchased_currency === 'number' ? event.price_in_purchased_currency : null;
    if (event.cancel_reason === 'CUSTOMER_SUPPORT' || (price !== null && price < 0) || (purchased !== null && purchased < 0)) {
      return 'revoke';
    }
    return 'ignore';
  }
  if (event.type === 'TRANSFER') {
    return 'transfer';
  }
  return 'ignore';
}

export function resolveRevenueCatUser(event: Record<string, unknown>): 
  | { kind: 'user'; id: string }
  | { kind: 'anonymous' }
  | { kind: 'missing' } {
  const candidates: string[] = [];
  if (typeof event.app_user_id === 'string') {
    candidates.push(event.app_user_id);
  }
  if (typeof event.original_app_user_id === 'string') {
    candidates.push(event.original_app_user_id);
  }
  if (Array.isArray(event.aliases)) {
    for (const alias of event.aliases) {
      if (typeof alias === 'string') {
        candidates.push(alias);
      }
    }
  }
  const uuid = candidates.find((candidate) => isUuid(candidate));
  if (uuid) {
    return { kind: 'user', id: uuid };
  }
  if (candidates.some((candidate) => candidate.startsWith('$RCAnonymousID'))) {
    return { kind: 'anonymous' };
  }
  return { kind: 'missing' };
}

function ignored(log: (message: string) => void, message: string): WebhookResult {
  log(message);
  return { ok: true, status: 200, ignored: true };
}

export async function handleRevenueCatWebhook(input: {
  payload: unknown;
  authHeader: string | null;
  secret: string;
  store: UnlockStore;
  intents: IntentLookup;
  allowedEnvironments: ReadonlySet<string>;
  nowIso: string;
  log?: (message: string) => void;
  credits?: CreditPackLedger;
}): Promise<WebhookResult> {
  const log = input.log ?? (() => undefined);
  if (!verifyRevenueCatAuth(input.authHeader, input.secret)) {
    return { ok: false, status: 401 };
  }
  if (!input.payload || typeof input.payload !== 'object') {
    return ignored(log, 'revenuecat webhook ignored malformed payload');
  }
  const event = (input.payload as { event?: unknown }).event;
  if (!event || typeof event !== 'object') {
    return ignored(log, 'revenuecat webhook ignored malformed payload');
  }
  const record = event as Record<string, unknown>;
  if (typeof record.id !== 'string' || record.id.length === 0 || typeof record.type !== 'string') {
    return ignored(log, 'revenuecat webhook ignored malformed payload');
  }
  const environment = typeof record.environment === 'string' ? record.environment : '';
  if (!input.allowedEnvironments.has(environment)) {
    return ignored(log, 'revenuecat webhook ignored environment');
  }
  const productCode = typeof record.product_id === 'string' ? record.product_id : '';
  if (isCreditPackCode(productCode)) {
    return handleCreditPack(record, productCode, input.credits, input.nowIso, log);
  }
  const action = classifyRevenueCatEvent({
    type: record.type,
    cancel_reason: record.cancel_reason,
  });
  if (action === 'transfer') {
    return ignored(log, 'revenuecat webhook ignored transfer');
  }
  if (action === 'ignore') {
    return { ok: true, status: 200 };
  }
  const user = resolveRevenueCatUser(record);
  if (user.kind === 'anonymous') {
    return ignored(log, 'revenuecat webhook ignored anonymous customer');
  }
  if (user.kind === 'missing') {
    return ignored(log, 'revenuecat webhook ignored customer');
  }
  if (!resolvePlanProduct({ productCode })) {
    return ignored(log, 'revenuecat webhook ignored product');
  }
  try {
    const planId = await resolvePlanId(input.intents, input.store, user.id, productCode, record, action);
    if (!planId) {
      return ignored(log, 'revenuecat webhook ignored plan');
    }
    const transactionId = textValue(record.transaction_id);
    const payment: PaymentEvent = {
      provider: 'revenuecat',
      eventId: record.id,
      productCode,
      planId,
      ownerId: user.id,
      externalId: transactionId ?? record.id,
      kind: action === 'revoke' ? 'refund' : 'purchase',
    };
    const result = await applyPaymentEvent(payment, input.store, input.nowIso);
    if (!result.ok) {
      return ignored(log, 'revenuecat webhook ignored plan');
    }
    return { ok: true, status: 200, replayed: result.replayed };
  } catch {
    return { ok: false, status: 500 };
  }
}

async function handleCreditPack(
  record: Record<string, unknown>,
  productCode: string,
  ledger: CreditPackLedger | undefined,
  _nowIso: string,
  log: (message: string) => void,
): Promise<WebhookResult> {
  const action = classifyCreditPackEvent({
    type: String(record.type),
    cancel_reason: record.cancel_reason,
    price: record.price,
    price_in_purchased_currency: record.price_in_purchased_currency,
  });
  if (action === 'transfer' || action === 'ignore') {
    return action === 'transfer'
      ? ignored(log, 'revenuecat webhook ignored transfer')
      : { ok: true, status: 200 };
  }
  const user = resolveRevenueCatUser(record);
  if (user.kind === 'anonymous') {
    return ignored(log, 'revenuecat webhook ignored anonymous customer');
  }
  if (user.kind === 'missing') {
    return ignored(log, 'revenuecat webhook ignored customer');
  }
  if (!ledger) {
    return ignored(log, 'revenuecat webhook ignored credit pack');
  }
  const product = await ledger.product(productCode);
  if (!product) {
    return ignored(log, 'revenuecat webhook ignored credit pack');
  }
  if (!product.isActive) {
    log('revenuecat credit pack inactive; store charge still credits the ledger');
  }
  const transactionId = textValue(record.transaction_id);
  const originalId = textValue(record.original_transaction_id) ?? transactionId;
  const grantKey = `rc:${originalId ?? String(record.id)}`;
  const eventKey = transactionId ? `rc:${transactionId}` : `rc:${String(record.id)}`;
  const quantity =
    typeof record.quantity === 'number' && Number.isFinite(record.quantity) && record.quantity > 0
      ? Math.floor(record.quantity)
      : 1;
  try {
    if (action === 'grant') {
      const granted = await ledger.grant({
        ownerId: user.id,
        amount: product.credits * quantity,
        key: eventKey,
        providerRef: transactionId ?? String(record.id),
        productCode,
      });
      return { ok: true, status: 200, replayed: !granted.applied };
    }
    if (action === 'revoke') {
      const candidates = [transactionId, originalId]
        .filter((value): value is string => typeof value === 'string' && value.length > 0)
        .filter((value, index, all) => all.indexOf(value) === index)
        .map((value) => `rc:${value}`);
      let applied = false;
      for (const originalKey of candidates) {
        const revoked = await ledger.revoke({
          originalKey,
          revokeKey: `rc_revoke:${String(record.id)}:${originalKey}`,
        });
        if (revoked.applied) {
          applied = true;
          break;
        }
      }
      if (!applied) {
        log('revoke_unmatched');
      }
      return { ok: true, status: 200 };
    }
    const restored = await ledger.regrant({
      ownerId: user.id,
      originalKey: grantKey,
      key: `rc_regrant:${String(record.id)}`,
      providerRef: transactionId ?? String(record.id),
      productCode,
    });
    return { ok: true, status: 200, replayed: !restored.applied };
  } catch {
    return { ok: false, status: 500 };
  }
}

function textValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

async function planIdForStoreTransaction(
  intents: IntentLookup,
  event: Record<string, unknown>,
): Promise<string | null> {
  const transactionId = textValue(event.transaction_id);
  if (transactionId) {
    const planId = await intents.planForTransaction(transactionId);
    if (planId) {
      return planId;
    }
  }
  const originalId = textValue(event.original_transaction_id);
  if (!originalId || originalId === transactionId) {
    return null;
  }
  return intents.planForTransaction(originalId);
}

async function planIdFromHint(
  store: UnlockStore,
  ownerId: string,
  event: Record<string, unknown>,
): Promise<string | null> {
  const hint =
    attributeValue(event.subscriber_attributes, 'plan_id') ||
    (typeof event.plan_id === 'string' ? event.plan_id : '');
  if (!isUuid(hint)) {
    return null;
  }
  const plan = await store.loadPlan(hint, ownerId);
  return plan ? plan.id : null;
}

async function resolvePlanId(
  intents: IntentLookup,
  store: UnlockStore,
  ownerId: string,
  productCode: string,
  event: Record<string, unknown>,
  action: 'grant' | 'revoke' | 'regrant',
): Promise<string | null> {
  if (action === 'grant') {
    const claimed = await intents.claim({
      ownerId,
      productCode,
      eventId: typeof event.id === 'string' ? event.id : '',
      transactionId: textValue(event.transaction_id),
    });
    if (claimed) {
      return claimed;
    }
    return planIdFromHint(store, ownerId, event);
  }
  return planIdForStoreTransaction(intents, event);
}

export function revenueCatWebhookResponse(result: WebhookResult): Response {
  if (!result.ok) {
    return Response.json(
      { ok: false, reason: result.status === 401 ? 'unauthorized' : 'error' },
      { status: result.status },
    );
  }
  const body: { ok: true; ignored?: true } = { ok: true };
  if (result.ignored) {
    body.ignored = true;
  }
  return Response.json(body, { status: 200 });
}

if (import.meta.main) {
  const activeEnvironments = allowedEnvironments(Deno.env.get('REVENUECAT_ALLOWED_ENVIRONMENTS'));
  console.info(
    `revenuecat webhook accepting environments: ${[...activeEnvironments].join(',')}`,
  );
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    let payload: unknown = null;
    try {
      payload = await request.json();
    } catch {
      return revenueCatWebhookResponse({
        ok: true,
        status: 200,
        ignored: true,
      });
    }
    const { createUnlockStore } = await import('../_shared/unlock-store.ts');
    const result = await handleRevenueCatWebhook({
      payload,
      authHeader: request.headers.get('Authorization'),
      secret: Deno.env.get('REVENUECAT_WEBHOOK_AUTH') ?? '',
      store: await createUnlockStore(),
      intents: await liveIntentLookup(),
      credits: await liveCreditLedger(),
      allowedEnvironments: activeEnvironments,
      nowIso: new Date().toISOString(),
      log: (message) => {
        console.info(message);
      },
    });
    return revenueCatWebhookResponse(result);
  });
}

async function liveIntentLookup(): Promise<IntentLookup> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  return {
    async claim(input) {
      const { data, error } = await client.rpc('claim_store_purchase_intent', {
        p_owner: input.ownerId,
        p_product: input.productCode,
        p_event_id: input.eventId,
        p_transaction_id: input.transactionId,
      });
      if (error) {
        throw error;
      }
      return typeof data === 'string' ? data : null;
    },
    async planForTransaction(transactionId) {
      const { data, error } = await client
        .from('store_purchase_intents')
        .select('plan_id')
        .eq('store_transaction_id', transactionId)
        .limit(1)
        .maybeSingle();
      if (error) {
        throw error;
      }
      return data && typeof data.plan_id === 'string' ? data.plan_id : null;
    },
  };
}

async function liveCreditLedger(): Promise<CreditPackLedger> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  return {
    async product(code) {
      const { data, error } = await client
        .from('credit_products')
        .select('credits, is_active')
        .eq('product_code', code)
        .maybeSingle();
      if (error || !data || typeof data.credits !== 'number') {
        return null;
      }
      return { credits: data.credits, isActive: data.is_active === true };
    },
    async grant(input) {
      const { data, error } = await client.rpc('credit_grant', {
        p_owner: input.ownerId,
        p_amount: input.amount,
        p_kind: 'pack_purchase',
        p_key: input.key,
        p_ref_type: 'credit_pack',
        p_ref_id: input.productCode,
        p_provider: 'revenuecat',
        p_provider_ref: input.providerRef,
        p_product: input.productCode,
        p_amount_cents: null,
        p_currency: 'cad',
        p_metadata: {},
      });
      if (error) {
        throw error;
      }
      const row = Array.isArray(data) ? (data[0] as { applied?: boolean } | undefined) : (data as { applied?: boolean } | null);
      return { applied: row?.applied === true };
    },
    async revoke(input) {
      const { data, error } = await client.rpc('credit_revoke_purchase', {
        p_original_key: input.originalKey,
        p_revoke_key: input.revokeKey,
        p_fraction: 1,
        p_kind: 'pack_revoke',
      });
      if (error) {
        throw error;
      }
      const row = Array.isArray(data) ? (data[0] as { applied?: boolean } | undefined) : (data as { applied?: boolean } | null);
      return { applied: row?.applied === true };
    },
    async regrant(input) {
      const { data, error } = await client.rpc('credit_regrant', {
        p_owner: input.ownerId,
        p_original_key: input.originalKey,
        p_key: input.key,
        p_provider: 'revenuecat',
        p_provider_ref: input.providerRef,
        p_product: input.productCode,
      });
      if (error) {
        throw error;
      }
      const row = Array.isArray(data) ? (data[0] as { applied?: boolean } | undefined) : (data as { applied?: boolean } | null);
      return { applied: row?.applied === true };
    },
  };
}
