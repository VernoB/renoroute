import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { beginPayment } from './begin-payment.ts';

const planId = 'plan-1';

test('a store platform never asks for a web checkout', async () => {
  for (const platform of ['ios', 'android']) {
    let checkedOut = false;
    const result = await beginPayment({
      platform,
      planId,
      productCode: 'renoroute_plan_standard',
      returnOrigin: 'https://renoroute.app',
      async purchase() {
        return { ok: true };
      },
      async requestCheckout() {
        checkedOut = true;
        return { ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_x' };
      },
      openCheckout() {
        checkedOut = true;
      },
    });
    assert.equal(result, 'started');
    assert.equal(checkedOut, false);
  }
});

test('store copy never mentions Stripe or a website checkout', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../');
  const storeKeys = [
    'payIap',
    'storePricePending',
    'storeBillingNote',
    'restore',
    'sandboxOnly',
    'customerCenterUnavailable',
  ] as const;
  for (const file of ['en.json', 'fr.json']) {
    const payments = JSON.parse(
      readFileSync(path.join(root, 'packages/shared/src/i18n', file), 'utf8'),
    ).payments as Record<string, string>;
    for (const key of storeKeys) {
      assert.equal(typeof payments[key], 'string', `${file} ${key}`);
      assert.doesNotMatch(
        payments[key] ?? '',
        /stripe|checkout\.stripe|https?:\/\//i,
        `${file} ${key}`,
      );
    }
  }
});

test('web opens a test checkout and refuses a live session URL', async () => {
  const opened: string[] = [];
  const locales: string[] = [];
  const started = await beginPayment({
    platform: 'web',
    planId,
    productCode: 'renoroute_plan_standard',
    returnOrigin: 'http://127.0.0.1:8081',
    locale: 'en',
    async purchase() {
      throw new Error('store purchase on web');
    },
    async requestCheckout(body) {
      locales.push(body.locale);
      return { ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_parity' };
    },
    openCheckout(url) {
      opened.push(url);
    },
  });
  assert.equal(started, 'started');
  assert.deepEqual(opened, ['https://checkout.stripe.com/c/pay/cs_test_parity']);
  assert.deepEqual(locales, ['en']);

  const refused = await beginPayment({
    platform: 'android',
    planId,
    productCode: 'renoroute_plan_premium',
    returnOrigin: 'http://127.0.0.1:8081',
    async purchase() {
      return { ok: false, reason: 'not_configured' };
    },
    async requestCheckout() {
      return {
        ok: true,
        url: 'https://checkout.stripe.com/c/pay/' + ['cs', 'live', 'nope'].join('_'),
      };
    },
    openCheckout(url) {
      opened.push(url);
    },
  });
  assert.equal(refused, 'not_configured');

  const live = await beginPayment({
    platform: 'web',
    planId,
    productCode: 'renoroute_plan_standard',
    returnOrigin: 'http://127.0.0.1:8081',
    async purchase() {
      return { ok: true };
    },
    async requestCheckout() {
      return {
        ok: true,
        url: 'https://checkout.stripe.com/c/pay/' + ['cs', 'live', 'nope'].join('_'),
      };
    },
    openCheckout(url) {
      opened.push(url);
    },
  });
  assert.equal(live, 'error');
  assert.equal(opened.length, 1);
});
