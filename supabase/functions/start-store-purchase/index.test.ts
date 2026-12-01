import { parseStartStorePurchase, startStorePurchase } from './index.ts';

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
    insertIntent: async () => {
      refused.push('inserted');
    },
  });
  if (forbidden.ok || forbidden.reason !== 'forbidden' || refused.length !== 0) {
    throw new Error('foreign plan must be refused');
  }
  const rows: Array<{ ownerId: string; planId: string; productCode: string }> = [];
  const ok = await startStorePurchase({
    planId: plan,
    productCode: 'renoroute_plan_standard',
    userId: user,
    ownsPlan: async () => true,
    insertIntent: async (row) => {
      rows.push(row);
    },
  });
  if (!ok.ok || rows.length !== 1 || rows[0]?.productCode !== 'renoroute_plan_standard') {
    throw new Error('owned plan should record an intent');
  }
});
