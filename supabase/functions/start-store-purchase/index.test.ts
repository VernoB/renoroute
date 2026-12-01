import { cancelStorePurchase, parseStartStorePurchase, startStorePurchase } from './index.ts';

const user = '11111111-1111-4111-8111-111111111111';
const plan = '22222222-2222-4222-8222-222222222222';

Deno.test('start-store-purchase rejects a non-plan product and a non-uuid plan', () => {
  if (parseStartStorePurchase({ planId: plan, productCode: 'lifetime' })) {
    throw new Error('lifetime is not a plan product');
  }
  if (parseStartStorePurchase({ planId: 'plan-1', productCode: 'renoroute_plan_standard' })) {
    throw new Error('plan id must be a uuid');
  }
});

Deno.test('start-store-purchase records an intent only when the caller owns the plan', async () => {
  const refused: string[] = [];
  const forbidden = await startStorePurchase({
    planId: plan,
    productCode: 'renoroute_plan_premium',
    userId: user,
    ownsPlan: async () => false,
    closeOpenIntents: async () => {
      refused.push('closed');
    },
    insertIntent: async () => {
      refused.push('inserted');
      return 'intent-foreign';
    },
  });
  if (forbidden.ok || forbidden.reason !== 'forbidden' || refused.length !== 0) {
    throw new Error('foreign plan must be refused');
  }
  const steps: string[] = [];
  const rows: Array<{ ownerId: string; planId: string; productCode: string }> = [];
  const ok = await startStorePurchase({
    planId: plan,
    productCode: 'renoroute_plan_standard',
    userId: user,
    ownsPlan: async () => true,
    closeOpenIntents: async (ownerId) => {
      steps.push(`close:${ownerId}`);
    },
    insertIntent: async (row) => {
      steps.push('insert');
      rows.push(row);
      return 'intent-new';
    },
  });
  if (
    !ok.ok ||
    ok.intentId !== 'intent-new' ||
    rows.length !== 1 ||
    rows[0]?.productCode !== 'renoroute_plan_standard' ||
    steps.join(',') !== `close:${user},insert`
  ) {
    throw new Error('owned plan should close open intents, then record a new one');
  }
});

Deno.test('start-store-purchase cancel closes one intent for the caller', async () => {
  const closed: string[] = [];
  const invalid = await cancelStorePurchase({
    intentId: 'not-a-uuid',
    userId: user,
    closeIntent: async () => {
      closed.push('closed');
    },
  });
  const ok = await cancelStorePurchase({
    intentId: plan,
    userId: user,
    closeIntent: async (intentId, userId) => {
      closed.push(`${intentId}:${userId}`);
    },
  });
  if (invalid.ok || invalid.reason !== 'invalid' || !ok.ok || closed.join(',') !== `${plan}:${user}`) {
    throw new Error('cancel should close only a uuid intent');
  }
});
