import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isCreditPackCode, isCreditTransactionKind } from './codes.ts';
import { isPlanProductCode } from '../payments/products.ts';
import { creditProductSchema, creditTransactionSchema } from './schemas.ts';

test('credit packs are not plan products', () => {
  assert.equal(isCreditPackCode('renoroute_credits_10'), true);
  assert.equal(isCreditPackCode('renoroute_plan_standard'), false);
  assert.equal(isPlanProductCode('renoroute_credits_10'), false);
  assert.equal(isPlanProductCode('renoroute_plan_premium'), true);
});

test('inactive packs may omit a price', () => {
  const parsed = creditProductSchema.safeParse({
    productCode: 'renoroute_credits_30',
    credits: 30,
    amountCents: null,
    currency: 'cad',
    isActive: false,
  });
  assert.equal(parsed.success, true);
});

test('a zero delta is allowed only for a revoke that records a shortfall', () => {
  const base = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    ownerId: null,
    idempotencyKey: 'revoke:1',
    createdAt: '2026-12-02T00:00:00.000Z',
  };
  assert.equal(
    creditTransactionSchema.safeParse({
      ...base,
      delta: 0,
      kind: 'pack_revoke',
      metadata: { shortfall: 4 },
    }).success,
    true,
  );
  assert.equal(
    creditTransactionSchema.safeParse({
      ...base,
      delta: 0,
      kind: 'plan_revoke',
      metadata: { shortfall: 1 },
    }).success,
    true,
  );
  assert.equal(
    creditTransactionSchema.safeParse({ ...base, delta: 0, kind: 'pack_revoke' }).success,
    false,
  );
});

test('a zero delta is not a ledger row', () => {
  const parsed = creditTransactionSchema.safeParse({
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    ownerId: null,
    delta: 0,
    kind: 'admin_adjust',
    idempotencyKey: 'admin:1',
    createdAt: '2026-12-02T00:00:00.000Z',
  });
  assert.equal(parsed.success, false);
  assert.equal(isCreditTransactionKind('generation_refund'), true);
});
