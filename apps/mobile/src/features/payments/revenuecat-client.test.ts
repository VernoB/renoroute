import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveCreditStoreProduct } from './revenuecat-catalog.ts';

const PRODUCT_CATEGORY = { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' } as const;

test('getProducts is called with NON_SUBSCRIPTION for credit packs', async () => {
  const calls: Array<[string[], string | undefined]> = [];
  const product = await resolveCreditStoreProduct(
    {
      getProducts: async (ids, type) => {
        calls.push([ids, type]);
        return [{ identifier: 'renoroute_credits_10' }];
      },
      getOfferings: async () => ({ all: {} }),
    },
    'renoroute_credits_10',
    PRODUCT_CATEGORY,
  );
  assert.deepEqual(calls, [[['renoroute_credits_10'], 'NON_SUBSCRIPTION']]);
  assert.deepEqual(product, { identifier: 'renoroute_credits_10' });
});

test('credits offering is used when getProducts returns nothing', async () => {
  let offeringsCalled = false;
  const product = await resolveCreditStoreProduct(
    {
      getProducts: async () => [],
      getOfferings: async () => {
        offeringsCalled = true;
        return {
          all: {
            credits: {
              availablePackages: [{ product: { identifier: 'renoroute_credits_30' } }],
            },
          },
        };
      },
    },
    'renoroute_credits_30',
    PRODUCT_CATEGORY,
  );
  assert.equal(offeringsCalled, true);
  assert.deepEqual(product, { identifier: 'renoroute_credits_30' });
});

test('returns null when neither getProducts nor credits offering has the pack', async () => {
  const product = await resolveCreditStoreProduct(
    {
      getProducts: async () => [],
      getOfferings: async () => ({
        all: {
          credits: {
            availablePackages: [{ product: { identifier: 'renoroute_credits_10' } }],
          },
        },
      }),
    },
    'renoroute_credits_30',
    PRODUCT_CATEGORY,
  );
  assert.equal(product, null);
});

test('the credits fallback ignores the current pointer and reads only lookup_key credits', async () => {
  const product = await resolveCreditStoreProduct(
    {
      getProducts: async () => [],
      getOfferings: async () => ({
        current: {
          availablePackages: [{ product: { identifier: 'renoroute_credits_10' } }],
        },
        all: {
          $rc_monthly: {
            availablePackages: [{ product: { identifier: 'renoroute_credits_10' } }],
          },
          credits: {
            availablePackages: [{ product: { identifier: 'renoroute_credits_30' } }],
          },
        },
      }),
    },
    'renoroute_credits_10',
    PRODUCT_CATEGORY,
  );
  assert.equal(product, null);
});
