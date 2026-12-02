import assert from 'node:assert/strict';
import { test } from 'node:test';

import { creditMarginCheck, pricePerCreditUsd } from './margin.ts';

test('a credit price at three times the image cost passes', () => {
  const result = creditMarginCheck({ pricePerCreditUsd: 0.12, imageCostUsd: 0.04 });
  assert.equal(result.ok, true);
  assert.equal(result.floorUsd, 0.12);
});

test('a thinner margin fails', () => {
  const result = creditMarginCheck({ pricePerCreditUsd: 0.11, imageCostUsd: 0.04, multiple: 3 });
  assert.equal(result.ok, false);
});

test('FX and cents stay outside the checker', () => {
  assert.equal(pricePerCreditUsd({ amountCents: null, credits: 10, usdPerCad: 0.73 }), null);
  assert.equal(pricePerCreditUsd({ amountCents: 500, credits: 10, usdPerCad: null }), null);
  assert.equal(pricePerCreditUsd({ amountCents: 500, credits: 10, usdPerCad: 0.7 }), 0.35);
});
