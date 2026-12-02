import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pollStudioUntilDone, type StudioClient } from './studio-client.ts';

test('pollStudioUntilDone stops when every image is terminal', async () => {
  let calls = 0;
  const client: Pick<StudioClient, 'get'> = {
    async get() {
      calls += 1;
      if (calls === 1) {
        return {
          ok: true,
          images: [{ id: '1', status: 'pending', signedUrl: null }],
          balance: 1,
        };
      }
      return {
        ok: true,
        images: [{ id: '1', status: 'succeeded', signedUrl: 'https://example.test/a.jpg' }],
        balance: 1,
      };
    },
  };
  const result = await pollStudioUntilDone(client, 'session', { intervalMs: 1, maxMs: 100 });
  assert.equal(result?.images[0]?.status, 'succeeded');
  assert.equal(calls, 2);
});

test('pollStudioUntilDone returns null when aborted', async () => {
  const client: Pick<StudioClient, 'get'> = {
    async get() {
      return {
        ok: true,
        images: [{ id: '1', status: 'pending', signedUrl: null }],
        balance: 0,
      };
    },
  };
  const result = await pollStudioUntilDone(client, 'session', {
    intervalMs: 1,
    maxMs: 50,
    signal: { aborted: true },
  });
  assert.equal(result, null);
});
