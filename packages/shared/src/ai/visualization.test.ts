import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  parseVisualizationInput,
  shouldAttemptVisualization,
  unavailableVisualization,
  visualizationPrompt,
} from './visualization.ts';

test('accepts a stored photo id and a short measure hint', () => {
  const parsed = parseVisualizationInput({
    locale: 'fr',
    photoId: '11111111-1111-4111-8111-111111111111',
    measureHint: 'attic insulation',
  });
  assert.equal(parsed.ok, true);
});

test('rejects a client image payload', () => {
  const parsed = parseVisualizationInput({
    locale: 'en',
    imageDataUrl: 'data:image/jpeg;base64,aGVsbG8=',
  });
  assert.equal(parsed.ok, false);
});

test('requires AI consent and the image-preview flag', () => {
  assert.equal(
    shouldAttemptVisualization({ env: {}, consentAiAt: '2026-10-22T12:00:00.000Z' }),
    true,
  );
  assert.equal(shouldAttemptVisualization({ env: {}, consentAiAt: null }), false);
  assert.equal(
    shouldAttemptVisualization({
      env: { AI_IMAGE_PREVIEW_ENABLED: 'false' },
      consentAiAt: '2026-10-22T12:00:00.000Z',
    }),
    false,
  );
});

test('unavailable results never include an after image', () => {
  const result = unavailableVisualization('model_unavailable');
  assert.equal(result.available, false);
  assert.equal(result.afterImageDataUrl, null);
});

test('the prompt asks for an illustration of the same house', () => {
  const text = visualizationPrompt({ locale: 'en', measureHint: 'windows' });
  assert.match(text, /illustration only/);
  assert.match(text, /windows/);
  assert.doesNotMatch(text, /NB Power|Énergie NB/);
});
