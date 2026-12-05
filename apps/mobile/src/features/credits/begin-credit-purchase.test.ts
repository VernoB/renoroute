import assert from 'node:assert/strict';
import { test } from 'node:test';

import { beginCreditPurchase } from './begin-credit-purchase.ts';

test('ios never opens web checkout for credits', async () => {
  let checkout = false;
  const result = await beginCreditPurchase({
    platform: 'ios',
    productCode: 'renoroute_credits_10',
    returnOrigin: 'https://renoroute.app',
    purchase: async () => ({ ok: true }),
    requestCheckout: async () => {
      checkout = true;
      return { ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_123' };
    },
    openCheckout: () => {
      checkout = true;
    },
    loadBalance: async () => 10,
    balanceBefore: 0,
  });
  assert.equal(checkout, false);
  assert.equal(result === 'credited' || result === 'pending', true);
});

test('android never opens web checkout for credits', async () => {
  let opened = false;
  await beginCreditPurchase({
    platform: 'android',
    productCode: 'renoroute_credits_30',
    returnOrigin: 'https://renoroute.app',
    purchase: async () => ({ ok: false, reason: 'cancelled' }),
    requestCheckout: async () => {
      opened = true;
      return null;
    },
    openCheckout: () => {
      opened = true;
    },
    loadBalance: async () => 0,
  });
  assert.equal(opened, false);
});
