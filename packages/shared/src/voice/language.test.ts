import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveVoiceLanguage, ttsVoice } from './language.ts';

test('voice language follows the app unless the person chose a language', () => {
  assert.equal(resolveVoiceLanguage('auto', 'fr'), 'fr');
  assert.equal(resolveVoiceLanguage('auto', 'en'), 'en');
  assert.equal(resolveVoiceLanguage('en', 'fr'), 'en');
  assert.equal(ttsVoice('fr'), 'fr_marie_neutral');
  assert.equal(ttsVoice('en'), 'en_paul_neutral');
});
