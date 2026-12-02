import { createCreditCheckout, mockStripeCheckoutClient } from './index.ts';

const pack = { credits: 10, amountCents: 800, isActive: true };

Deno.test('an inactive or unpriced pack is not for sale', async () => {
  const inactive = await createCreditCheckout(
    { productCode: 'renoroute_credits_10', returnOrigin: 'http://127.0.0.1:8081', platform: 'web' },
    'owner',
    async () => ({ credits: 10, amountCents: null, isActive: false }),
    mockStripeCheckoutClient(),
    {},
  );
  if (inactive.ok || inactive.reason !== 'not_for_sale') {
    throw new Error('expected not_for_sale');
  }
});

Deno.test('ios cannot start a credit checkout', async () => {
  const result = await createCreditCheckout(
    { productCode: 'renoroute_credits_10', returnOrigin: 'http://127.0.0.1:8081', platform: 'ios' },
    'owner',
    async () => pack,
    mockStripeCheckoutClient(),
    { STRIPE_SECRET_KEY: 'sk_test_123' },
  );
  if (result.ok || result.reason !== 'invalid') {
    throw new Error('expected invalid');
  }
});

Deno.test('a foreign origin is rejected', async () => {
  const result = await createCreditCheckout(
    { productCode: 'renoroute_credits_30', returnOrigin: 'https://evil.example', platform: 'web' },
    'owner',
    async () => ({ ...pack, credits: 30 }),
    mockStripeCheckoutClient(),
    { STRIPE_SECRET_KEY: 'sk_test_123' },
  );
  if (result.ok || result.reason !== 'invalid') {
    throw new Error('expected invalid origin');
  }
});

Deno.test('an allowed origin returns the mock test checkout', async () => {
  const result = await createCreditCheckout(
    { productCode: 'renoroute_credits_10', returnOrigin: 'http://127.0.0.1:8081', platform: 'web' },
    'owner',
    async () => pack,
    mockStripeCheckoutClient(),
    { STRIPE_SECRET_KEY: 'sk_test_123' },
  );
  if (!result.ok || !result.url.includes('checkout.stripe.test')) {
    throw new Error('expected the test checkout url');
  }
});
