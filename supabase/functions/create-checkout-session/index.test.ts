import {
  PLAN_PRODUCTS,
  planReceiptTitle,
} from '../../../packages/shared/src/payments/products.ts';

import {
  createCheckoutSession,
  mockStripeCheckoutClient,
  stripeClientFromEnv,
  type CheckoutStore,
} from './index.ts';

const ownerId = 'owner-1';
const env = {
  CHECKOUT_SUCCESS_URL: 'renoroute://plan/payment-result?status=success',
  CHECKOUT_CANCEL_URL: 'renoroute://plan/payment-result?status=cancel',
};

function store(overrides: Partial<CheckoutStore> = {}): CheckoutStore {
  return {
    async loadPlan() {
      return { id: 'plan-1', ownerId, unlockedAt: null };
    },
    async findSucceededPayment() {
      return null;
    },
    async insertPendingPayment() {
      return { id: 'pay-1' };
    },
    ...overrides,
  };
}

Deno.test('creates a session from the server catalog and ignores the client price', async () => {
  const recorded: Array<{ amountCents: number; productCode: string; provider: 'stripe' }> = [];
  const stripe = mockStripeCheckoutClient({
    id: 'cs_test_1',
    url: 'https://checkout.stripe.test/1',
  });
  const result = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_standard', amountCents: 1 },
    ownerId,
    store({
      async insertPendingPayment(row) {
        recorded.push(row);
        return { id: 'pay-1' };
      },
    }),
    stripe,
    env,
  );
  if (result.ok !== true) {
    throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  }
  if (result.sessionId !== 'cs_test_1') {
    throw new Error('session id was not the mock');
  }
  const payment = recorded[0];
  if (!payment || payment.amountCents !== PLAN_PRODUCTS.renoroute_plan_standard.amountCents) {
    throw new Error('client amount was not ignored');
  }
  if (payment.provider !== 'stripe') {
    throw new Error('provider was not stripe');
  }
});

Deno.test('does not create a session when the plan is already unlocked', async () => {
  const result = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_standard' },
    ownerId,
    store({
      async loadPlan() {
        return { id: 'plan-1', ownerId, unlockedAt: '2026-10-23T12:00:00.000Z' };
      },
    }),
    mockStripeCheckoutClient(),
    env,
  );
  if (result.ok !== false || result.reason !== 'already_paid') {
    throw new Error(`expected already_paid, got ${JSON.stringify(result)}`);
  }
});

Deno.test('does not create a session when a succeeded payment exists', async () => {
  const result = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_premium' },
    ownerId,
    store({
      async findSucceededPayment() {
        return { id: 'pay-ok' };
      },
    }),
    mockStripeCheckoutClient(),
    env,
  );
  if (result.ok !== false || result.reason !== 'already_paid') {
    throw new Error(`expected already_paid, got ${JSON.stringify(result)}`);
  }
});

Deno.test('rejects an unknown product or another owner', async () => {
  const invalid = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'plan_free' },
    ownerId,
    store(),
    mockStripeCheckoutClient(),
    env,
  );
  if (invalid.ok !== false || invalid.reason !== 'invalid') {
    throw new Error('unknown product was accepted');
  }
  const forbidden = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_standard' },
    ownerId,
    store({
      async loadPlan() {
        return { id: 'plan-1', ownerId: 'other', unlockedAt: null };
      },
    }),
    mockStripeCheckoutClient(),
    env,
  );
  if (forbidden.ok !== false || forbidden.reason !== 'forbidden') {
    throw new Error('other-owner plan was accepted');
  }
});

Deno.test('placeholder Stripe keys stay on the mock client', async () => {
  const client = stripeClientFromEnv({ STRIPE_SECRET_KEY: 'sk_test_replace_me' });
  const session = await client.createSession({
    planId: 'plan-1',
    ownerId,
    productCode: 'renoroute_plan_standard',
    productName: planReceiptTitle('renoroute_plan_standard', 'fr'),
    amountCents: 1,
    successUrl: env.CHECKOUT_SUCCESS_URL,
    cancelUrl: env.CHECKOUT_CANCEL_URL,
  });
  if (!session.url.includes('checkout.stripe.test')) {
    throw new Error('placeholder key called a live Stripe URL');
  }
});

Deno.test('rejects a live Stripe key and an unknown return origin', async () => {
  const live = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_standard' },
    ownerId,
    store(),
    mockStripeCheckoutClient(),
    { ...env, STRIPE_SECRET_KEY: ['sk', 'live', '51abc'].join('_') },
  );
  if (live.ok !== false || live.reason !== 'error') {
    throw new Error(`live key was accepted: ${JSON.stringify(live)}`);
  }
  const evil = await createCheckoutSession(
    {
      planId: 'plan-1',
      productCode: 'renoroute_plan_standard',
      returnOrigin: 'https://evil.example',
    },
    ownerId,
    store(),
    mockStripeCheckoutClient(),
    env,
  );
  if (evil.ok !== false || evil.reason !== 'invalid') {
    throw new Error(`evil origin was accepted: ${JSON.stringify(evil)}`);
  }
  const recorded: string[] = [];
  const web = await createCheckoutSession(
    {
      planId: 'plan-1',
      productCode: 'renoroute_plan_standard',
      returnOrigin: 'http://127.0.0.1:8081',
    },
    ownerId,
    store(),
    {
      async createSession(input) {
        recorded.push(input.successUrl);
        return { id: 'cs_test_web', url: 'https://checkout.stripe.test/web' };
      },
    },
    env,
  );
  if (web.ok !== true || !recorded[0]?.includes('http://127.0.0.1:8081/plan/payment-result')) {
    throw new Error(`web return url missing: ${JSON.stringify(web)} ${recorded.join(',')}`);
  }
  if (!recorded[0]?.includes('{CHECKOUT_SESSION_ID}')) {
    throw new Error('stripe session placeholder missing');
  }
  const pages: string[] = [];
  const hosted = await createCheckoutSession(
    {
      planId: 'plan-1',
      productCode: 'renoroute_plan_standard',
      returnOrigin: 'https://vernob.github.io',
    },
    ownerId,
    store(),
    {
      async createSession(input) {
        pages.push(input.successUrl, input.cancelUrl);
        return { id: 'cs_test_pages', url: 'https://checkout.stripe.test/pages' };
      },
    },
    env,
  );
  if (hosted.ok !== true) {
    throw new Error(`pages origin was refused: ${JSON.stringify(hosted)}`);
  }
  if (
    pages[0] !==
    'https://vernob.github.io/renoroute/app/plan/payment-result?status=success&planId=plan-1&session_id={CHECKOUT_SESSION_ID}'
  ) {
    throw new Error(`pages success url was ${pages[0] ?? ''}`);
  }
  if (
    pages[1] !==
    'https://vernob.github.io/renoroute/app/plan/payment-result?status=cancel&planId=plan-1'
  ) {
    throw new Error(`pages cancel url was ${pages[1] ?? ''}`);
  }
});

Deno.test('the Stripe line item uses the locale title and the server amount', async () => {
  const bodies: string[] = [];
  const client = stripeClientFromEnv(
    { STRIPE_SECRET_KEY: 'sk_test_51abc', APP_ENV: 'local' },
    async (_url, init) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({
          id: 'cs_test_named',
          url: 'https://checkout.stripe.com/c/pay/cs_test_named',
        }),
      );
    },
  );
  const named: Array<{ productName: string }> = [];
  const result = await createCheckoutSession(
    { planId: 'plan-1', productCode: 'renoroute_plan_premium', locale: 'en-CA' },
    ownerId,
    store(),
    {
      async createSession(input) {
        named.push({ productName: input.productName });
        return client.createSession(input);
      },
    },
    { ...env, STRIPE_SECRET_KEY: 'sk_test_51abc', APP_ENV: 'local' },
  );
  if (result.ok !== true) {
    throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  }
  if (named[0]?.productName !== planReceiptTitle('renoroute_plan_premium', 'en')) {
    throw new Error(`receipt name was ${named[0]?.productName ?? ''}`);
  }
  const params = new URLSearchParams(bodies[0] ?? '');
  if (
    params.get('line_items[0][price_data][product_data][name]') !==
    planReceiptTitle('renoroute_plan_premium', 'en')
  ) {
    throw new Error('receipt name was not the English plan title');
  }
  if (params.get('line_items[0][price_data][unit_amount]') !== '9900') {
    throw new Error('server amount missing');
  }
  if ([...params.keys()].some((key) => key.includes('automatic_tax'))) {
    throw new Error('Stripe Tax was enabled');
  }
});
