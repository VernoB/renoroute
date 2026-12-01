import { resolvePlanProduct } from '../../../packages/shared/src/payments/products.ts';
import { type PaymentEvent } from '../../../packages/shared/src/payments/unlock.ts';

import { applyPaymentEvent, verifyRevenueCatAuth, type UnlockStore } from '../_shared/payment-event.ts';

export { verifyRevenueCatAuth };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const GRANT_TYPES = new Set(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE']);

export type PurchaseIntent = {
  id: string;
  planId: string;
  ownerId: string;
  productCode: string;
};

export type IntentLookup = {
  oldestOpen: (ownerId: string, productCode: string) => Promise<PurchaseIntent | null>;
  latestConsumed: (ownerId: string, productCode: string) => Promise<PurchaseIntent | null>;
  consume: (id: string, eventId: string) => Promise<void>;
};

export type WebhookResult = {
  ok: boolean;
  status: number;
  replayed?: boolean;
  ignored?: boolean;
};

type RevenueCatAction = 'grant' | 'revoke' | 'ignore' | 'transfer';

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
  const productCode = typeof record.product_id === 'string' ? record.product_id : '';
  if (!resolvePlanProduct({ productCode })) {
    return ignored(log, 'revenuecat webhook ignored product');
  }
  try {
    const planId = await resolvePlanId(input.intents, input.store, user.id, productCode, record, action);
    if (!planId) {
      return ignored(log, 'revenuecat webhook ignored plan');
    }
    const payment: PaymentEvent = {
      provider: 'revenuecat',
      eventId: record.id,
      productCode,
      planId,
      ownerId: user.id,
      externalId: typeof record.transaction_id === 'string' ? record.transaction_id : record.id,
      kind: action === 'grant' ? 'purchase' : 'refund',
    };
    const result = await applyPaymentEvent(payment, input.store, input.nowIso);
    if (!result.ok) {
      return ignored(log, 'revenuecat webhook ignored plan');
    }
    if (!result.replayed && action === 'grant') {
      const open = await input.intents.oldestOpen(user.id, productCode);
      if (open && open.planId === planId) {
        await input.intents.consume(open.id, record.id);
      }
    }
    return { ok: true, status: 200, replayed: result.replayed };
  } catch {
    return { ok: false, status: 500 };
  }
}

async function resolvePlanId(
  intents: IntentLookup,
  store: UnlockStore,
  ownerId: string,
  productCode: string,
  event: Record<string, unknown>,
  action: 'grant' | 'revoke',
): Promise<string | null> {
  if (action === 'grant') {
    const open = await intents.oldestOpen(ownerId, productCode);
    if (open && open.ownerId === ownerId) {
      return open.planId;
    }
  } else {
    const consumed = await intents.latestConsumed(ownerId, productCode);
    if (consumed && consumed.ownerId === ownerId) {
      return consumed.planId;
    }
  }
  const hint =
    attributeValue(event.subscriber_attributes, 'plan_id') ||
    (typeof event.plan_id === 'string' ? event.plan_id : '');
  if (!isUuid(hint)) {
    return null;
  }
  const plan = await store.loadPlan(hint, ownerId);
  return plan ? plan.id : null;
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
      allowedEnvironments: allowedEnvironments(Deno.env.get('REVENUECAT_ALLOWED_ENVIRONMENTS')),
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
  const read = async (
    ownerId: string,
    productCode: string,
    consumed: boolean,
  ): Promise<PurchaseIntent | null> => {
    let query = client
      .from('store_purchase_intents')
      .select('id, plan_id, owner_id, product_code, created_at')
      .eq('owner_id', ownerId)
      .eq('product_code', productCode)
      .order('created_at', { ascending: !consumed })
      .limit(1);
    query = consumed ? query.not('consumed_at', 'is', null) : query.is('consumed_at', null);
    const { data, error } = await query.maybeSingle();
    if (error) {
      throw error;
    }
    if (!data || typeof data.id !== 'string' || typeof data.plan_id !== 'string') {
      return null;
    }
    return {
      id: data.id,
      planId: data.plan_id,
      ownerId: typeof data.owner_id === 'string' ? data.owner_id : ownerId,
      productCode,
    };
  };
  return {
    oldestOpen: (ownerId, productCode) => read(ownerId, productCode, false),
    latestConsumed: (ownerId, productCode) => read(ownerId, productCode, true),
    async consume(id, eventId) {
      const { error } = await client
        .from('store_purchase_intents')
        .update({ consumed_at: new Date().toISOString(), revenuecat_event_id: eventId })
        .eq('id', id)
        .is('consumed_at', null);
      if (error) {
        throw error;
      }
    },
  };
}
