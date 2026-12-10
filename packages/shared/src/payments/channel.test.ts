import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  isStripeTestCheckoutUrl,
  mayLinkToWebCheckout,
  resolveCheckoutUrls,
  stripeKeyMode,
  webCheckoutAvailable,
  webCheckoutEnabled,
  webCheckoutUrls,
} from './channel.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

test('only a test Stripe secret is accepted', () => {
  assert.equal(stripeKeyMode(undefined), 'missing');
  assert.equal(stripeKeyMode('sk_test_replace_me'), 'missing');
  assert.equal(stripeKeyMode('sk_test_51abc'), 'test');
  assert.equal(stripeKeyMode('rk_test_51abc'), 'test');
  assert.equal(stripeKeyMode(['sk', 'live', '51abc'].join('_')), 'refused');
  assert.equal(stripeKeyMode(['rk', 'live', '51abc'].join('_')), 'refused');
});

test('store apps cannot open web checkout and a bad return origin is dropped', () => {
  assert.equal(mayLinkToWebCheckout('web'), true);
  assert.equal(mayLinkToWebCheckout('ios'), false);
  assert.equal(mayLinkToWebCheckout('android'), false);
  const urls = webCheckoutUrls('http://127.0.0.1:8081', 'plan-1');
  assert.equal(urls?.successUrl.includes('{CHECKOUT_SESSION_ID}'), true);
  assert.equal(urls?.successUrl.startsWith('http://127.0.0.1:8081/plan/payment-result'), true);
  assert.equal(webCheckoutUrls('https://evil.example', 'plan-1'), null);
  const production = webCheckoutUrls('https://renoroute.app', 'plan-1');
  assert.equal(
    production?.successUrl,
    'https://renoroute.app/app/plan/payment-result?status=success&planId=plan-1&session_id={CHECKOUT_SESSION_ID}',
  );
  assert.equal(
    production?.cancelUrl,
    'https://renoroute.app/app/plan/payment-result?status=cancel&planId=plan-1',
  );
  const legacyPages = webCheckoutUrls('https://vernob.github.io', 'plan-1');
  assert.equal(
    legacyPages?.successUrl,
    'https://vernob.github.io/renoroute/app/plan/payment-result?status=success&planId=plan-1&session_id={CHECKOUT_SESSION_ID}',
  );
  assert.deepEqual(
    resolveCheckoutUrls(
      {
        CHECKOUT_SUCCESS_URL: 'renoroute://plan/payment-result?status=success',
        CHECKOUT_CANCEL_URL: 'renoroute://plan/payment-result?status=cancel',
      },
      'https://evil.example',
      'plan-1',
    ),
    null,
  );
});

test('checkout navigation stays on a test-mode Stripe URL', () => {
  assert.equal(isStripeTestCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_parity'), true);
  assert.equal(isStripeTestCheckoutUrl('https://checkout.stripe.test/mock'), true);
  assert.equal(
    isStripeTestCheckoutUrl(
      'https://checkout.stripe.com/c/pay/' + ['cs', 'live', 'parity'].join('_'),
    ),
    false,
  );
  assert.equal(isStripeTestCheckoutUrl('https://evil.example/cs_test_parity'), false);
  assert.equal(isStripeTestCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_parity'), false);
});

test('the security doc cites the store rules and keeps checkout off the native app', () => {
  assert.equal(webCheckoutEnabled('1'), true);
  assert.equal(webCheckoutEnabled('0'), false);
  assert.equal(webCheckoutEnabled(undefined), false);
  assert.equal(webCheckoutAvailable({ platform: 'web', stripeFlag: '1' }), true);
  assert.equal(webCheckoutAvailable({ platform: 'web', stripeFlag: '0' }), false);
  assert.equal(webCheckoutAvailable({ platform: 'web' }), false);
  assert.equal(webCheckoutAvailable({ platform: 'ios', stripeFlag: '1' }), false);
  assert.equal(webCheckoutAvailable({ platform: 'android', stripeFlag: '1' }), false);
  const security = readFileSync(path.join(repoRoot, 'docs/05-security.md'), 'utf8');
  assert.match(security, /https:\/\/developer\.apple\.com\/app-store\/review\/guidelines\//);
  assert.match(
    security,
    /https:\/\/support\.google\.com\/googleplay\/android-developer\/answer\/10281818/,
  );
  assert.match(
    security,
    /https:\/\/support\.google\.com\/googleplay\/android-developer\/answer\/17161464/,
  );
  assert.match(security, /Canada/);
  const paywall = readFileSync(
    path.join(repoRoot, 'apps/mobile/src/features/payments/begin-payment.ts'),
    'utf8',
  );
  assert.match(paywall, /mayLinkToWebCheckout/);
  assert.match(paywall, /isStripeTestCheckoutUrl/);
});
