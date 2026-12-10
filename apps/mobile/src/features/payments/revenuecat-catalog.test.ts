import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createSerialQueue,
  customerHasStorePurchase,
  IGNORED_OFFERING_LOOKUPS,
  offeringPackages,
  packageForProduct,
  paywallClose,
  paywallGrantsAccess,
  pricesFromPackages,
  purchaseOutcome,
  revenueCatUiLocale,
  selectRevenueCatApiKey,
  shouldSyncStoreUser,
  storePurchaseGate,
  storeUserMatchesSession,
} from './revenuecat-catalog.ts';

test('release builds refuse a test key and a key for the other store', () => {
  assert.equal(
    selectRevenueCatApiKey({
      dev: true,
      platform: 'ios',
      iosKey: 'appl_public',
      testKey: 'test_public',
    }),
    'test_public',
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: false,
      platform: 'ios',
      iosKey: 'appl_public',
      testKey: 'test_public',
    }),
    'appl_public',
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: false,
      platform: 'ios',
      iosKey: 'test_public',
    }),
    null,
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: false,
      platform: 'android',
      androidKey: 'goog_public',
      iosKey: 'appl_public',
    }),
    'goog_public',
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: false,
      platform: 'android',
      androidKey: 'appl_public',
    }),
    null,
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: true,
      platform: 'web',
      testKey: 'test_public',
    }),
    null,
  );
  assert.equal(
    selectRevenueCatApiKey({
      dev: false,
      platform: 'ios',
      iosKey: 'appl_replace_me',
    }),
    null,
  );
});

test('a purchase requires the store user to match the signed-in account', () => {
  assert.equal(storeUserMatchesSession('user-1', 'user-1'), true);
  assert.equal(storeUserMatchesSession('user-1', 'user-2'), false);
  assert.equal(storeUserMatchesSession('$RCAnonymousID:abc', 'user-1'), false);
  assert.equal(storeUserMatchesSession('user-1', null), false);
});

test('identity changes skip a refresh and log out only a signed-in store user', () => {
  assert.equal(shouldSyncStoreUser('user-1', 'user-1', false), 'skip');
  assert.equal(shouldSyncStoreUser('user-1', 'user-2', false), 'login');
  assert.equal(shouldSyncStoreUser('$RCAnonymousID:abc', null, true), 'skip');
  assert.equal(shouldSyncStoreUser('user-1', null, false), 'logout');
  assert.equal(storePurchaseGate({ configured: false, userId: 'user-1' }), 'not_configured');
  assert.equal(storePurchaseGate({ configured: true, userId: null }), 'signed_out');
  assert.equal(storePurchaseGate({ configured: true, userId: 'user-1' }), 'ready');
});

test('the identity queue runs one change at a time', async () => {
  const enqueue = createSerialQueue();
  const order: string[] = [];
  let started = false;
  let resolveFirst = () => undefined;
  const first = enqueue(
    () =>
      new Promise<void>((resolve) => {
        resolveFirst = () => {
          order.push('first');
          resolve();
        };
        started = true;
      }),
  );
  await Promise.resolve();
  const second = enqueue(async () => {
    order.push('second');
  });
  assert.equal(started, true);
  assert.deepEqual(order, []);
  resolveFirst();
  await first;
  await second;
  assert.deepEqual(order, ['first', 'second']);
});

test('paywall locale follows the app language', () => {
  assert.equal(revenueCatUiLocale('fr'), 'fr-CA');
  assert.equal(revenueCatUiLocale('en-CA'), 'en-CA');
  assert.equal(revenueCatUiLocale(undefined), 'fr-CA');
});

test('packages match the store product id and ignore the package type', () => {
  const packages = [
    {
      identifier: '$rc_custom',
      packageType: 'CUSTOM',
      product: { identifier: 'renoroute_plan_standard', priceString: 'store-price' },
    },
    {
      identifier: 'other',
      packageType: 'CUSTOM',
      product: { identifier: 'other_plan', priceString: 'other-price' },
    },
  ];
  assert.equal(
    packageForProduct(packages, 'renoroute_plan_standard')?.product.identifier,
    'renoroute_plan_standard',
  );
  assert.equal(packageForProduct(packages, 'renoroute_plan_premium'), null);
  assert.deepEqual(
    pricesFromPackages(packages, ['renoroute_plan_standard', 'renoroute_plan_premium']),
    {
      renoroute_plan_standard: 'store-price',
    },
  );
});

test('paywall results do not treat a closed sheet as an unlock', () => {
  assert.equal(paywallClose('PURCHASED'), 'purchased');
  assert.equal(paywallClose('RESTORED'), 'restored');
  assert.equal(paywallClose('CANCELLED'), 'cancelled');
  assert.equal(paywallClose('NOT_PRESENTED'), 'not_presented');
  assert.equal(paywallClose('ERROR'), 'error');
  assert.equal(paywallGrantsAccess('purchased'), true);
  assert.equal(paywallGrantsAccess('restored'), true);
  assert.equal(paywallGrantsAccess('not_presented'), false);
  assert.equal(paywallGrantsAccess('cancelled'), false);
});

test('purchase errors distinguish cancel, pending, and already owned', () => {
  assert.equal(purchaseOutcome({ userCancelled: true, code: '2' }), 'cancelled');
  assert.equal(purchaseOutcome({ code: '1' }), 'cancelled');
  assert.equal(
    purchaseOutcome({ userInfo: { readableErrorCode: 'PAYMENT_PENDING_ERROR' } }),
    'pending',
  );
  assert.equal(purchaseOutcome({ code: '6' }), 'alreadyOwned');
  assert.equal(
    purchaseOutcome({ readableErrorCode: 'PRODUCT_ALREADY_PURCHASED_ERROR' }),
    'alreadyOwned',
  );
  assert.equal(purchaseOutcome({ code: '10' }), 'error');
  assert.equal(purchaseOutcome('nope'), 'error');
});

test('a restore with no store purchase is empty', () => {
  assert.equal(customerHasStorePurchase({}), false);
  assert.equal(customerHasStorePurchase({ allPurchasedProductIdentifiers: ['yearly'] }), true);
});

test('paywall and credits read only their lookup_key offerings', () => {
  const packages = {
    all: {
      default: {
        availablePackages: [
          {
            identifier: '$rc_custom',
            packageType: 'CUSTOM',
            product: { identifier: 'renoroute_plan_standard', priceString: '49 $' },
          },
        ],
      },
      credits: {
        availablePackages: [
          {
            identifier: '$rc_custom',
            packageType: 'CUSTOM',
            product: { identifier: 'renoroute_credits_10', priceString: '10 $' },
          },
        ],
      },
      $rc_monthly: {
        availablePackages: [
          {
            identifier: '$rc_monthly',
            packageType: 'MONTHLY',
            product: { identifier: 'monthly_sub', priceString: '9 $' },
          },
        ],
      },
      $rc_annual: {
        availablePackages: [
          {
            identifier: '$rc_annual',
            packageType: 'ANNUAL',
            product: { identifier: 'annual_sub', priceString: '90 $' },
          },
        ],
      },
      $rc_lifetime: {
        availablePackages: [
          {
            identifier: '$rc_lifetime',
            packageType: 'LIFETIME',
            product: { identifier: 'lifetime_sub', priceString: '190 $' },
          },
        ],
      },
    },
  };
  assert.deepEqual(IGNORED_OFFERING_LOOKUPS, ['$rc_monthly', '$rc_annual', '$rc_lifetime']);
  assert.deepEqual(
    offeringPackages(packages, 'default').map((pack) => pack.product.identifier),
    ['renoroute_plan_standard'],
  );
  assert.deepEqual(
    offeringPackages(packages, 'credits').map((pack) => pack.product.identifier),
    ['renoroute_credits_10'],
  );
  for (const lookup of IGNORED_OFFERING_LOOKUPS) {
    assert.deepEqual(offeringPackages(packages, lookup), []);
  }
  assert.deepEqual(offeringPackages(packages, 'missing'), []);
});
