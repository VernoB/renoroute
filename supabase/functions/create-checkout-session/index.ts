import { isCreditPackCode } from '../../../packages/shared/src/credits/codes.ts';
import en from '../../../packages/shared/src/i18n/en.json' with { type: 'json' };
import fr from '../../../packages/shared/src/i18n/fr.json' with { type: 'json' };
import {
  resolveCheckoutUrls,
  stripeKeyMode,
  webCreditCheckoutUrls,
} from '../../../packages/shared/src/payments/channel.ts';
import {
  checkoutLocale,
  planReceiptTitle,
  resolvePlanProduct,
} from '../../../packages/shared/src/payments/products.ts';

export type CheckoutPlan = {
  id: string;
  ownerId: string;
  unlockedAt: string | null;
};

export type CheckoutStore = {
  loadPlan: (planId: string, ownerId: string) => Promise<CheckoutPlan | null>;
  findSucceededPayment: (planId: string) => Promise<{ id: string } | null>;
  insertPendingPayment: (row: {
    ownerId: string;
    planId: string;
    productCode: string;
    amountCents: number;
    provider: 'stripe';
    stripeCheckoutSessionId: string;
  }) => Promise<{ id: string }>;
};

export type StripeCheckoutClient = {
  createSession: (input: {
    planId: string;
    ownerId: string;
    productCode: string;
    productName: string;
    amountCents: number;
    successUrl: string;
    cancelUrl: string;
  }) => Promise<{ id: string; url: string }>;
  createCreditSession?: (input: {
    ownerId: string;
    productCode: string;
    productName: string;
    amountCents: number;
    successUrl: string;
    cancelUrl: string;
  }) => Promise<{ id: string; url: string }>;
};

export type CreateCheckoutOk = {
  ok: true;
  url: string;
  sessionId: string;
};

export type CreateCheckoutErr = {
  ok: false;
  reason: 'forbidden' | 'already_paid' | 'invalid' | 'error' | 'not_for_sale';
};

export type CreateCheckoutResult = CreateCheckoutOk | CreateCheckoutErr;

export type CreateCheckoutEnv = {
  CHECKOUT_SUCCESS_URL?: string;
  CHECKOUT_CANCEL_URL?: string;
  STRIPE_SECRET_KEY?: string;
  APP_ENV?: string;
};

export type CreditPackRow = {
  credits: number;
  amountCents: number | null;
  isActive: boolean;
};

export async function createCreditCheckout(
  input: { productCode: unknown; returnOrigin?: unknown; locale?: unknown; platform?: unknown },
  ownerId: string,
  loadPack: (code: string) => Promise<CreditPackRow | null>,
  stripe: StripeCheckoutClient,
  env: CreateCheckoutEnv,
): Promise<CreateCheckoutResult> {
  if (input.platform === 'ios' || input.platform === 'android') {
    return { ok: false, reason: 'invalid' };
  }
  if (!isCreditPackCode(input.productCode) || !stripe.createCreditSession) {
    return { ok: false, reason: 'invalid' };
  }
  const pack = await loadPack(input.productCode);
  if (!pack || !pack.isActive || pack.amountCents === null) {
    return { ok: false, reason: 'not_for_sale' };
  }
  if (stripeKeyMode(env.STRIPE_SECRET_KEY) === 'refused') {
    return { ok: false, reason: 'error' };
  }
  if (typeof input.returnOrigin !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  const urls = webCreditCheckoutUrls(input.returnOrigin);
  if (!urls) {
    return { ok: false, reason: 'invalid' };
  }
  const locale = checkoutLocale(input.locale);
  const names = locale === 'en' ? en.credits : fr.credits;
  try {
    const session = await stripe.createCreditSession({
      ownerId,
      productCode: input.productCode,
      productName: input.productCode === 'renoroute_credits_30' ? names.pack30Title : names.pack10Title,
      amountCents: pack.amountCents,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
    });
    return { ok: true, url: session.url, sessionId: session.id };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export function mockStripeCheckoutClient(
  session: { id: string; url: string } = {
    id: 'cs_test_mock',
    url: 'https://checkout.stripe.test/mock',
  },
): StripeCheckoutClient {
  return {
    async createSession() {
      return session;
    },
    async createCreditSession() {
      return session;
    },
  };
}

export function stripeClientFromEnv(
  env: CreateCheckoutEnv,
  fetchFn: typeof fetch = fetch,
): StripeCheckoutClient {
  const mode = stripeKeyMode(env.STRIPE_SECRET_KEY);
  const hosted = env.APP_ENV === 'production' || env.APP_ENV === 'preview';
  if (mode === 'refused' || (mode === 'missing' && hosted)) {
    return {
      async createSession() {
        throw new Error(mode === 'refused' ? 'stripe_live_refused' : 'stripe_unconfigured');
      },
      async createCreditSession() {
        throw new Error(mode === 'refused' ? 'stripe_live_refused' : 'stripe_unconfigured');
      },
    };
  }
  if (mode === 'missing') {
    return mockStripeCheckoutClient();
  }
  return {
    async createSession(input) {
      const response = await fetchFn('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY ?? ''}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          mode: 'payment',
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          client_reference_id: input.planId,
          'metadata[owner_id]': input.ownerId,
          'metadata[product_code]': input.productCode,
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': 'cad',
          'line_items[0][price_data][unit_amount]': String(input.amountCents),
          'line_items[0][price_data][product_data][name]': input.productName,
        }),
      });
      if (!response.ok) {
        throw new Error('stripe_session_failed');
      }
      const body = (await response.json()) as { id?: string; url?: string };
      if (!body.id || !body.url) {
        throw new Error('stripe_session_invalid');
      }
      return { id: body.id, url: body.url };
    },
    async createCreditSession(input) {
      const response = await fetchFn('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY ?? ''}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          mode: 'payment',
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          'metadata[owner_id]': input.ownerId,
          'metadata[product_code]': input.productCode,
          'metadata[kind]': 'credits',
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': 'cad',
          'line_items[0][price_data][unit_amount]': String(input.amountCents),
          'line_items[0][price_data][product_data][name]': input.productName,
        }),
      });
      if (!response.ok) {
        throw new Error('stripe_session_failed');
      }
      const body = (await response.json()) as { id?: string; url?: string };
      if (!body.id || !body.url) {
        throw new Error('stripe_session_invalid');
      }
      return { id: body.id, url: body.url };
    },
  };
}

export async function createCheckoutSession(
  input: {
    planId: unknown;
    productCode: unknown;
    amountCents?: unknown;
    returnOrigin?: unknown;
    locale?: unknown;
  },
  ownerId: string,
  store: CheckoutStore,
  stripe: StripeCheckoutClient,
  env: CreateCheckoutEnv,
): Promise<CreateCheckoutResult> {
  if (typeof input.planId !== 'string' || input.planId.length === 0) {
    return { ok: false, reason: 'invalid' };
  }
  const product = resolvePlanProduct({
    productCode: input.productCode,
    amountCents: input.amountCents,
  });
  if (!product) {
    return { ok: false, reason: 'invalid' };
  }

  const plan = await store.loadPlan(input.planId, ownerId);
  if (!plan || plan.ownerId !== ownerId) {
    return { ok: false, reason: 'forbidden' };
  }
  if (plan.unlockedAt) {
    return { ok: false, reason: 'already_paid' };
  }
  const paid = await store.findSucceededPayment(plan.id);
  if (paid) {
    return { ok: false, reason: 'already_paid' };
  }

  if (stripeKeyMode(env.STRIPE_SECRET_KEY) === 'refused') {
    return { ok: false, reason: 'error' };
  }
  const urls = resolveCheckoutUrls(env, input.returnOrigin, plan.id);
  if (!urls) {
    return { ok: false, reason: 'invalid' };
  }

  try {
    const session = await stripe.createSession({
      planId: plan.id,
      ownerId,
      productCode: product.code,
      productName: planReceiptTitle(product.code, checkoutLocale(input.locale)),
      amountCents: product.amountCents,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
    });
    await store.insertPendingPayment({
      ownerId,
      planId: plan.id,
      productCode: product.code,
      amountCents: product.amountCents,
      provider: 'stripe',
      stripeCheckoutSessionId: session.id,
    });
    return { ok: true, url: session.url, sessionId: session.id };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export function createCheckoutResponse(result: CreateCheckoutResult): Response {
  const status =
    result.ok === true
      ? 200
      : result.reason === 'forbidden'
        ? 401
        : result.reason === 'already_paid'
          ? 409
          :       result.reason === 'invalid'
            ? 400
            : result.reason === 'not_for_sale'
              ? 409
              : 500;
  return Response.json(result, { status });
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      return createCheckoutResponse({ ok: false, reason: 'error' });
    }
    return createCheckoutResponse(await serveCreateCheckout(request, body));
  });
}

async function serveCreateCheckout(request: Request, body: unknown): Promise<CreateCheckoutResult> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const { userFromAuthHeader } = await import('../_shared/jwt-user.ts');
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const authHeader = request.headers.get('Authorization');
  const userClient = createClient(url, anon, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
  });
  const service = createClient(url, serviceKey);
  const user = await userFromAuthHeader(authHeader, async () => {
    const { data } = await userClient.auth.getUser();
    return data.user ? { id: data.user.id } : null;
  });
  if (!user) {
    return { ok: false, reason: 'forbidden' };
  }
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (payload.kind === 'credits') {
    return createCreditCheckout(
      {
        productCode: payload.productCode,
        returnOrigin: payload.returnOrigin,
        locale: payload.locale,
        platform: payload.platform,
      },
      user.id,
      async (code) => {
        const { data } = await service
          .from('credit_products')
          .select('credits, amount_cents, is_active')
          .eq('product_code', code)
          .maybeSingle();
        if (!data || typeof data.credits !== 'number') {
          return null;
        }
        return {
          credits: data.credits,
          amountCents: typeof data.amount_cents === 'number' ? data.amount_cents : null,
          isActive: data.is_active === true,
        };
      },
      stripeClientFromEnv(Deno.env.toObject()),
      Deno.env.toObject(),
    );
  }
  return createCheckoutSession(
    {
      planId: payload.planId,
      productCode: payload.productCode,
      amountCents: payload.amountCents,
      returnOrigin: payload.returnOrigin,
      locale: payload.locale,
    },
    user.id,
    createCheckoutStore(
      userClient as unknown as LooseClient,
      service as unknown as LooseClient,
      user.id,
    ),
    stripeClientFromEnv(Deno.env.toObject()),
    Deno.env.toObject(),
  );
}

type LooseQuery = {
  select: (columns: string) => LooseQuery;
  insert: (row: unknown) => LooseQuery;
  eq: (column: string, value: unknown) => LooseQuery;
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null }>;
};

type LooseClient = {
  from: (table: string) => LooseQuery;
};

function createCheckoutStore(
  userClient: LooseClient,
  service: LooseClient,
  ownerId: string,
): CheckoutStore {
  return {
    async loadPlan(planId, requestOwnerId) {
      if (requestOwnerId !== ownerId) {
        return null;
      }
      const { data } = await userClient
        .from('plans')
        .select('id, owner_id, unlocked_at')
        .eq('id', planId)
        .eq('owner_id', ownerId)
        .maybeSingle();
      if (!data || typeof data.id !== 'string' || typeof data.owner_id !== 'string') {
        return null;
      }
      return {
        id: data.id,
        ownerId: data.owner_id,
        unlockedAt: typeof data.unlocked_at === 'string' ? data.unlocked_at : null,
      };
    },
    async findSucceededPayment(planId) {
      const { data } = await service
        .from('payments')
        .select('id')
        .eq('plan_id', planId)
        .eq('status', 'succeeded')
        .maybeSingle();
      return data && typeof data.id === 'string' ? { id: data.id } : null;
    },
    async insertPendingPayment(row) {
      const { data } = await service
        .from('payments')
        .insert({
          owner_id: row.ownerId,
          plan_id: row.planId,
          product_code: row.productCode,
          amount_cents: row.amountCents,
          tax_cents: 0,
          currency: 'cad',
          status: 'pending',
          provider: row.provider,
          stripe_checkout_session_id: row.stripeCheckoutSessionId,
        })
        .select('id')
        .maybeSingle();
      if (!data || typeof data.id !== 'string') {
        throw new Error('payment_insert_failed');
      }
      return { id: data.id };
    },
  };
}
