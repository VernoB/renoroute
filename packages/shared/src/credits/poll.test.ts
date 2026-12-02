import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pollCreditBalance } from './poll.ts';

test('polling reports credited once the balance reaches the target', async () => {
  let reads = 0;
  const result = await pollCreditBalance(
    async () => {
      reads += 1;
      return reads >= 2 ? 12 : 2;
    },
    12,
    { intervalMs: 1, timeoutMs: 50, sleep: async () => undefined },
  );
  assert.equal(result, 'credited');
});

test('polling stays pending when the balance never moves', async () => {
  const result = await pollCreditBalance(async () => 0, 10, {
    intervalMs: 5,
    timeoutMs: 10,
    sleep: async () => undefined,
  });
  assert.equal(result, 'pending');
});
