import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BREAKPOINT,
  WEB_FLOW_MAX_WIDTH,
  WEB_SHELL_MAX_WIDTH,
  WEB_WELCOME_CTA_MAX_WIDTH,
  breakpointForWidth,
} from './breakpoints.ts';

test('breakpointForWidth maps compact, medium, and wide bands', () => {
  assert.equal(breakpointForWidth(0), 'compact');
  assert.equal(breakpointForWidth(390), 'compact');
  assert.equal(breakpointForWidth(BREAKPOINT.compactMax), 'compact');
  assert.equal(breakpointForWidth(768), 'medium');
  assert.equal(breakpointForWidth(1024), 'medium');
  assert.equal(breakpointForWidth(BREAKPOINT.mediumMax), 'medium');
  assert.equal(breakpointForWidth(1200), 'wide');
  assert.equal(breakpointForWidth(1440), 'wide');
});

test('breakpointForWidth treats non-finite widths as compact', () => {
  assert.equal(breakpointForWidth(Number.NaN), 'compact');
  assert.equal(breakpointForWidth(Number.POSITIVE_INFINITY), 'compact');
});

test('web layout width tokens stay in the expected range', () => {
  assert.equal(WEB_SHELL_MAX_WIDTH, 1120);
  assert.equal(WEB_FLOW_MAX_WIDTH, 640);
  assert.equal(WEB_WELCOME_CTA_MAX_WIDTH, 320);
  assert.ok(WEB_FLOW_MAX_WIDTH < WEB_SHELL_MAX_WIDTH);
  assert.ok(WEB_WELCOME_CTA_MAX_WIDTH * 2 <= WEB_FLOW_MAX_WIDTH);
});
