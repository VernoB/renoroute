import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AI_MODELS,
  DECIDED_PACK_CENTS,
  FX_DATE,
  IMAGE_FALLBACK_SLUG,
  IMAGE_PRIMARY_SLUG,
  PACK_FLOOR_CENTS,
  STT_FALLBACK_SLUG,
  STT_PRIMARY_SLUG,
  TTS_FALLBACK_SLUG,
  TTS_PRIMARY_SLUG,
  TTS_VOICES,
  buildImageRequest,
  grossFloorCad,
  imageModelSlug,
  nearestAspectRatio,
} from './models.ts';

test('pinned defaults match the checked table', () => {
  assert.equal(AI_MODELS.find((model) => model.role === 'image_edit')?.slug, IMAGE_PRIMARY_SLUG);
  assert.equal(imageModelSlug({}), IMAGE_PRIMARY_SLUG);
  assert.equal(imageModelSlug({ AI_IMAGE_MODEL: 'openrouter/auto' }), IMAGE_PRIMARY_SLUG);
  assert.equal(
    AI_MODELS.find((model) => model.role === 'image_edit_fallback')?.slug,
    IMAGE_FALLBACK_SLUG,
  );
  assert.equal(AI_MODELS.find((model) => model.role === 'transcribe')?.slug, STT_PRIMARY_SLUG);
  assert.equal(
    AI_MODELS.find((model) => model.role === 'transcribe_fallback')?.slug,
    STT_FALLBACK_SLUG,
  );
  assert.equal(AI_MODELS.find((model) => model.role === 'tts')?.slug, TTS_PRIMARY_SLUG);
  assert.equal(AI_MODELS.find((model) => model.role === 'tts_fallback')?.slug, TTS_FALLBACK_SLUG);
  assert.equal(TTS_VOICES.fr, 'fr_marie_neutral');
  assert.equal(TTS_VOICES.en, 'en_paul_neutral');
  assert.equal(FX_DATE, '2026-12-01');
});

test('image requests only send parameters the model supports', () => {
  const gpt = buildImageRequest({
    model: IMAGE_PRIMARY_SLUG,
    prompt: 'refresh',
    referenceDataUrl: 'data:image/jpeg;base64,abc',
    aspectRatio: '4:3',
    userHash: 'abc',
  });
  assert.equal(gpt.quality, 'high');
  assert.equal(gpt.output_format, 'jpeg');
  assert.deepEqual((gpt.provider as { only: string[] }).only, ['openai']);
  const mai = buildImageRequest({
    model: IMAGE_FALLBACK_SLUG,
    prompt: 'refresh',
    referenceDataUrl: 'data:image/jpeg;base64,abc',
    aspectRatio: '4:3',
    userHash: 'abc',
  });
  assert.equal('quality' in mai, false);
  assert.equal('output_format' in mai, false);
  assert.deepEqual((mai.provider as { only: string[] }).only, ['azure']);
});

test('aspect ratio picks the nearest supported frame', () => {
  assert.equal(nearestAspectRatio(1024, 768), '4:3');
  assert.equal(nearestAspectRatio(1024, 1024), '1:1');
});

test('pack floors and decided prices match the margin table', () => {
  assert.equal(grossFloorCad(10, 0.0645), 3.25);
  assert.equal(grossFloorCad(30, 0.0645), 9.74);
  assert.equal(grossFloorCad(10, 0.0705), 3.55);
  assert.equal(grossFloorCad(30, 0.0705), 10.65);
  assert.equal(DECIDED_PACK_CENTS.renoroute_credits_10, 499);
  assert.equal(DECIDED_PACK_CENTS.renoroute_credits_30, 1299);
  assert.ok(DECIDED_PACK_CENTS.renoroute_credits_10 >= PACK_FLOOR_CENTS.renoroute_credits_10);
  assert.ok(DECIDED_PACK_CENTS.renoroute_credits_30 >= PACK_FLOOR_CENTS.renoroute_credits_30);
});
