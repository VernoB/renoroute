import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readFunctionError } from './function-error.ts';

test('readFunctionError reads the reason from a function Response', async () => {
  const result = await readFunctionError({
    context: { json: async () => ({ ok: false, reason: 'insufficient_credits' }) },
  });
  assert.deepEqual(result, { reason: 'insufficient_credits' });
  assert.equal(await readFunctionError(null), null);
});
