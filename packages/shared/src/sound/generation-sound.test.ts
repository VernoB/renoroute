import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shouldPlayGenerationSound, toneWav } from './generation-sound.ts';

test('off produces no audio and each tone is a distinct wav', () => {
  assert.equal(shouldPlayGenerationSound('off'), false);
  assert.equal(toneWav('off'), null);
  const first = toneWav('tone_1');
  const second = toneWav('tone_2');
  assert.ok(first && first[0] === 82 && first[1] === 73);
  assert.notDeepEqual(first, second);
  assert.notDeepEqual(toneWav('tone_3'), toneWav('tone_4'));
});
