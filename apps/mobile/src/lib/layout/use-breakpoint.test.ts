import assert from 'node:assert/strict';
import { test } from 'node:test';

import { breakpointForWidth } from '../../../../../packages/shared/src/layout/breakpoints.ts';

test('useBreakpoint bands match the shared breakpoint helper', () => {
  assert.equal(breakpointForWidth(767), 'compact');
  assert.equal(breakpointForWidth(768), 'medium');
  assert.equal(breakpointForWidth(1199), 'medium');
  assert.equal(breakpointForWidth(1200), 'wide');
});
