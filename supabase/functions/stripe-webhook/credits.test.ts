import { applyStripeCreditEvent, handleStripeWebhook, type StripeCreditLedger } from './index.ts';
import { hmacSha256Hex } from '../_shared/payment-event.ts';
import { type UnlockStore } from '../_shared/payment-event.ts';

function ledger(): StripeCreditLedger & {
  grants: string[];
  revokes: Array<{ key: string; fraction: number }>;
  regrants: string[];
} {
  const grants: string[] = [];
  const revokes: Array<{ key: string; fraction: number }> = [];
  const regrants: string[] = [];
  return {
    grants,
    revokes,
    regrants,
    async productCredits() {
      return 10;
    },
    async grant(input) {
      if (grants.includes(input.key)) {
        return { applied: false };
      }
      grants.push(input.key);
      return { applied: true };
    },
    async findByPaymentIntent(id) {
      if (id === 'pi_123' || id === 'pi_lost') {
        return { ownerId: 'owner', key: `stripe:${id}`, productCode: 'renoroute_credits_10' };
      }
      return null;
    },
    async revoke(input) {
      revokes.push({ key: input.revokeKey, fraction: input.fraction });
    },
    async regrant(input) {
      regrants.push(input.key);
    },
  };
}

const store = {
  async eventAlreadyApplied() {
    return false;
  },
  async loadPlan() {
    return null;
  },
  async upsertPayment() {
    throw new Error('plan');
  },
  async writeUnlock() {
    return undefined;
  },
} as unknown as UnlockStore;

Deno.test('a paid credit session grants once and a replay does not', async () => {
  const credits = ledger();
  const payload = {
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_123',
        payment_status: 'paid',
        payment_intent: 'pi_123',
        amount_total: 1000,
        metadata: { kind: 'credits', owner_id: '11111111-1111-4111-8111-111111111111', product_code: 'renoroute_credits_10' },
      },
    },
  };
  const first = await applyStripeCreditEvent(payload, credits);
  const second = await applyStripeCreditEvent(payload, credits);
  if (!first?.ok || first.replayed || !second?.replayed || credits.grants.length !== 1) {
    throw new Error('expected one grant');
  }
});

Deno.test('a refund is proportional and found by payment intent, not session metadata', async () => {
  const credits = ledger();
  const result = await applyStripeCreditEvent(
    {
      id: 'evt_refund',
      type: 'charge.refunded',
      data: { object: { id: 'ch_1', payment_intent: 'pi_123', amount: 1000, amount_refunded: 500 } },
    },
    credits,
  );
  if (!result?.ok || credits.revokes[0]?.fraction !== 0.5) {
    throw new Error(`expected half revoke, got ${credits.revokes[0]?.fraction}`);
  }
});

Deno.test('a dispute revokes the pack and a won dispute is a credit event', async () => {
  const credits = ledger();
  await applyStripeCreditEvent(
    { id: 'dp_1', type: 'charge.dispute.created', data: { object: { payment_intent: 'pi_123' } } },
    credits,
  );
  const won = await applyStripeCreditEvent(
    { id: 'dp_1', type: 'charge.dispute.closed', data: { object: { payment_intent: 'pi_123', status: 'won' } } },
    credits,
  );
  if (!won?.ok || credits.revokes.length !== 1) {
    throw new Error('expected a full dispute revoke');
  }
});

Deno.test('charge.dispute.closed not-won does not regrant', async () => {
  const credits = ledger();
  await applyStripeCreditEvent(
    { id: 'dp_lost', type: 'charge.dispute.created', data: { object: { payment_intent: 'pi_lost' } } },
    credits,
  );
  const closed = await applyStripeCreditEvent(
    {
      id: 'dp_lost_closed',
      type: 'charge.dispute.closed',
      data: { object: { payment_intent: 'pi_lost', status: 'lost' } },
    },
    credits,
  );
  if (!closed?.ok || credits.regrants.length !== 0) {
    throw new Error('lost dispute must not regrant');
  }
});

Deno.test('plan events still pass through when the charge is not a credit pack', async () => {
  const payload = JSON.stringify({
    id: 'evt_plan',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_plan', payment_status: 'unpaid', metadata: {} } },
  });
  const secret = 'whsec_test';
  const stamp = '1700000000';
  const signature = await hmacSha256Hex(secret, `${stamp}.${payload}`);
  const result = await handleStripeWebhook(
    payload,
    `t=${stamp},v1=${signature}`,
    secret,
    store,
    '2026-12-02T12:00:00.000Z',
    ledger(),
  );
  if (!result.ok) {
    throw new Error('unpaid plan checkout should stay a 200 no-op');
  }
});
