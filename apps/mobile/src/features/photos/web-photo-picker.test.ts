import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WEB_LIBRARY_INPUT, WEB_PHOTO_INPUT } from './web-photo-picker.ts';

test('the web photo control accepts a camera capture and an image file', () => {
  assert.equal(WEB_PHOTO_INPUT.type, 'file');
  assert.equal(WEB_PHOTO_INPUT.accept, 'image/*');
  assert.equal(WEB_PHOTO_INPUT.capture, 'environment');
});

test('the web library control accepts images without forcing camera capture', () => {
  assert.equal(WEB_LIBRARY_INPUT.type, 'file');
  assert.equal(WEB_LIBRARY_INPUT.accept, 'image/*');
  assert.equal('capture' in WEB_LIBRARY_INPUT, false);
});
