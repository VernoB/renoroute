import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sentryInitDefaults, sentryTraceSampleRate } from './sentry-options.ts';

test('local verification keeps full tracing while production samples 10 percent', () => {
  assert.equal(sentryTraceSampleRate('local'), 1);
  assert.equal(sentryTraceSampleRate('production'), 0.1);
  assert.equal(sentryTraceSampleRate('staging'), 0.1);
});

test('Sentry privacy defaults never enable PII, replay, or logs', () => {
  assert.deepEqual(sentryInitDefaults, {
    sendDefaultPii: false,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    enableLogs: false,
  });
});
