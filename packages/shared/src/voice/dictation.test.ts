import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appendTranscript, reduceDictation, resolveVoiceLocale } from './dictation.ts';

test('dictation walks the permission and upload states', () => {
  let phase = reduceDictation('idle', { type: 'ask' });
  phase = reduceDictation(phase, { type: 'allow' });
  phase = reduceDictation(phase, { type: 'stop', seconds: 0.2 });
  assert.equal(phase, 'too_short');
  phase = reduceDictation('recording', { type: 'stop', seconds: 4 });
  phase = reduceDictation(phase, { type: 'uploaded' });
  phase = reduceDictation(phase, { type: 'transcript' });
  assert.equal(phase, 'done');
  assert.equal(reduceDictation('asking_permission', { type: 'deny' }), 'denied');
  assert.equal(reduceDictation('recording', { type: 'tick', seconds: 120 }), 'too_long');
});

test('a transcript is appended and stays editable text', () => {
  assert.equal(appendTranscript('lighter', 'cabinets'), 'lighter cabinets');
  assert.equal(resolveVoiceLocale('auto', 'fr'), 'fr');
  assert.equal(resolveVoiceLocale('en', 'fr'), 'en');
});
