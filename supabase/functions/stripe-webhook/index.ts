import { isCreditPackCode } from '../../../packages/shared/src/credits/codes.ts';
import { type PaymentEvent } from '../../../packages/shared/src/payments/unlock.ts';
import {
  applyPaymentEvent,
  hmacSha256Hex,
  verifyStripeSignature,
  type UnlockStore,
} from '../_shared/payment-event.ts';

export type StripeCreditLedger = {
  productCredits: (code: string) => Promise<number | null>;
  grant: (input: {
    ownerId: string;
    amount: number;
    key: string;
    providerRef: string;
    productCode: string;
    amountCents: number;
  }) => Promise<{ applied: boolean }>;
  findByPaymentIntent: (
    paymentIntentId: string,
  ) => Promise<{ ownerId: string; key: string; productCode: string } | null>;
  revoke: (input: { originalKey: string; revokeKey: string; fraction: number }) => Promise<void>;
  regrant: (input: {
    ownerId: string;
    originalKey: string;
    key: string;
    providerRef: string;
    productCode: string;
  }) => Promise<void>;
};

export { hmacSha256Hex, verifyStripeSignature };

export function paymentEventFromStripe(payload: unknown): PaymentEvent | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const event = payload as {
    id?: unknown;
    type?: unknown;
    data?: { object?: Record<string, unknown> };
  };
  if (typeof event.id !== 'string') {
    return null;
  }
  const object = event.data?.object ?? {};
  const metadata =
    object.metadata && typeof object.metadata === 'object'
      ? (object.metadata as Record<string, unknown>)
      : {};
  const planId =
    typeof object.client_reference_id === 'string'
      ? object.client_reference_id
      : typeof metadata.plan_id === 'string'
        ? metadata.plan_id
        : '';
  const ownerId = typeof metadata.owner_id === 'string' ? metadata.owner_id : '';
  const productCode = typeof metadata.product_code === 'string' ? metadata.product_code : '';
  const externalId =
    typeof object.id === 'string'
      ? object.id
      : typeof object.payment_intent === 'string'
        ? object.payment_intent
        : event.id;
  const paidCheckout =
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded';
  if (paidCheckout && object.payment_status === 'paid') {
    return {
      provider: 'stripe',
      eventId: event.id,
      productCode,
      planId,
      ownerId,
      externalId,
      kind: 'purchase',
    };
  }
  if (
    event.type === 'checkout.session.async_payment_failed' ||
    (event.type === 'checkout.session.completed' && object.payment_status !== 'paid')
  ) {
    return null;
  }
  if (event.type === 'charge.refunded') {
    return {
      provider: 'stripe',
      eventId: event.id,
      productCode:
        typeof metadata.product_code === 'string' ? metadata.product_code : 'renoroute_plan_standard',
      planId,
      ownerId,
      externalId,
      kind: 'refund',
    };
  }
  return null;
}

function metadataOf(object: Record<string, unknown>): Record<string, unknown> {
  return object.metadata && typeof object.metadata === 'object'
    ? (object.metadata as Record<string, unknown>)
    : {};
}

export async function applyStripeCreditEvent(
  payload: unknown,
  credits: StripeCreditLedger,
): Promise<{ ok: boolean; status: number; replayed?: boolean } | null> {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const event = payload as { id?: unknown; type?: unknown; data?: { object?: Record<string, unknown> } };
  if (typeof event.id !== 'string' || typeof event.type !== 'string') {
    return null;
  }
  const object = event.data?.object ?? {};
  const metadata = metadataOf(object);
  if (
    (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') &&
    metadata.kind === 'credits'
  ) {
    if (object.payment_status !== 'paid') {
      return { ok: true, status: 200 };
    }
    const ownerId = typeof metadata.owner_id === 'string' ? metadata.owner_id : '';
    const productCode = typeof metadata.product_code === 'string' ? metadata.product_code : '';
    const sessionId = typeof object.id === 'string' ? object.id : '';
    const paymentIntent = typeof object.payment_intent === 'string' ? object.payment_intent : '';
    const amountCents = typeof object.amount_total === 'number' ? object.amount_total : 0;
    if (!ownerId || !isCreditPackCode(productCode) || !sessionId || !paymentIntent) {
      return { ok: false, status: 400 };
    }
    const packCredits = await credits.productCredits(productCode);
    if (!packCredits) {
      return { ok: false, status: 400 };
    }
    const granted = await credits.grant({
      ownerId,
      amount: packCredits,
      key: `stripe:${sessionId}`,
      providerRef: paymentIntent,
      productCode,
      amountCents,
    });
    return { ok: true, status: 200, replayed: !granted.applied };
  }
  const paymentIntent =
    typeof object.payment_intent === 'string'
      ? object.payment_intent
      : typeof object.charge === 'object' &&
          object.charge &&
          typeof (object.charge as { payment_intent?: unknown }).payment_intent === 'string'
        ? (object.charge as { payment_intent: string }).payment_intent
        : '';
  if (!paymentIntent) {
    return null;
  }
  const pack = await credits.findByPaymentIntent(paymentIntent);
  if (!pack) {
    return null;
  }
  if (event.type === 'charge.refunded') {
    const amount = typeof object.amount === 'number' ? object.amount : 0;
    const refunded = typeof object.amount_refunded === 'number' ? object.amount_refunded : 0;
    const fraction = amount > 0 ? refunded / amount : 1;
    await credits.revoke({
      originalKey: pack.key,
      revokeKey: `stripe_refund:${String(object.id)}:${refunded}`,
      fraction,
    });
    return { ok: true, status: 200 };
  }
  if (event.type === 'charge.dispute.created') {
    await credits.revoke({ originalKey: pack.key, revokeKey: `stripe_dispute:${event.id}`, fraction: 1 });
    return { ok: true, status: 200 };
  }
  if (event.type === 'charge.dispute.closed' && object.status !== 'won') {
    return { ok: true, status: 200 };
  }
  if (event.type === 'charge.dispute.closed' && object.status === 'won') {
    await credits.regrant({
      ownerId: pack.ownerId,
      originalKey: pack.key,
      key: `stripe_dispute_won:${event.id}`,
      providerRef: paymentIntent,
      productCode: pack.productCode,
    });
    return { ok: true, status: 200 };
  }
  return null;
}

export async function handleStripeWebhook(
  payloadText: string,
  signature: string | null,
  secret: string,
  store: UnlockStore,
  nowIso: string,
  credits?: StripeCreditLedger,
): Promise<{ ok: boolean; status: number; replayed?: boolean }> {
  const signed = await verifyStripeSignature(payloadText, signature, secret);
  if (!signed) {
    return { ok: false, status: 400 };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(payloadText);
  } catch {
    return { ok: false, status: 400 };
  }
  if (credits) {
    const creditEvent = await applyStripeCreditEvent(payload, credits);
    if (creditEvent) {
      return creditEvent;
    }
  }
  const event = paymentEventFromStripe(payload);
  if (!event) {
    return { ok: true, status: 200 };
  }
  const result = await applyPaymentEvent(event, store, nowIso);
  if (!result.ok) {
    return { ok: false, status: result.reason === 'forbidden' ? 403 : 400 };
  }
  return { ok: true, status: 200, replayed: result.replayed };
}

export function stripeWebhookResponse(result: { ok: boolean; status: number }): Response {
  return Response.json(
    result.ok ? { ok: true } : { ok: false, reason: 'invalid' },
    { status: result.status },
  );
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    const payloadText = await request.text();
    const result = await handleStripeWebhook(
      payloadText,
      request.headers.get('stripe-signature'),
      Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '',
      await liveUnlockStore(),
      new Date().toISOString(),
      await liveStripeCredits(),
    );
    return stripeWebhookResponse(result);
  });
}

async function liveUnlockStore(): Promise<UnlockStore> {
  const { createUnlockStore } = await import('../_shared/unlock-store.ts');
  return createUnlockStore();
}

async function liveStripeCredits(): Promise<StripeCreditLedger> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  return {
    async productCredits(code) {
      const { data } = await client.from('credit_products').select('credits').eq('product_code', code).maybeSingle();
      return data && typeof data.credits === 'number' ? data.credits : null;
    },
    async grant(input) {
      const { data, error } = await client.rpc('credit_grant', {
        p_owner: input.ownerId,
        p_amount: input.amount,
        p_kind: 'pack_purchase',
        p_key: input.key,
        p_ref_type: 'credit_pack',
        p_ref_id: input.productCode,
        p_provider: 'stripe',
        p_provider_ref: input.providerRef,
        p_product: input.productCode,
        p_amount_cents: input.amountCents,
        p_currency: 'cad',
        p_metadata: {},
      });
      if (error) {
        throw error;
      }
      const row = Array.isArray(data) ? (data[0] as { applied?: boolean } | undefined) : (data as { applied?: boolean } | null);
      return { applied: row?.applied === true };
    },
    async findByPaymentIntent(paymentIntentId) {
      const { data } = await client
        .from('credit_transactions')
        .select('owner_id, idempotency_key, product_code')
        .eq('provider', 'stripe')
        .eq('provider_ref', paymentIntentId)
        .eq('kind', 'pack_purchase')
        .limit(1)
        .maybeSingle();
      if (!data || typeof data.owner_id !== 'string' || typeof data.idempotency_key !== 'string') {
        return null;
      }
      return {
        ownerId: data.owner_id,
        key: data.idempotency_key,
        productCode: typeof data.product_code === 'string' ? data.product_code : '',
      };
    },
    async revoke(input) {
      const { error } = await client.rpc('credit_revoke_purchase', {
        p_original_key: input.originalKey,
        p_revoke_key: input.revokeKey,
        p_fraction: input.fraction,
        p_kind: 'pack_revoke',
      });
      if (error) {
        throw error;
      }
    },
    async regrant(input) {
      const { error } = await client.rpc('credit_regrant', {
        p_owner: input.ownerId,
        p_original_key: input.originalKey,
        p_key: input.key,
        p_provider: 'stripe',
        p_provider_ref: input.providerRef,
        p_product: input.productCode,
      });
      if (error) {
        throw error;
      }
    },
  };
}
