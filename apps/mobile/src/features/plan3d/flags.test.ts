import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPlan3dEnabled } from './flags.ts';

test('plan3d stays off unless the flag is exactly 1', () => {
  assert.equal(isPlan3dEnabled({}), false);
  assert.equal(isPlan3dEnabled({ EXPO_PUBLIC_PLAN3D_ENABLED: '0' }), false);
  assert.equal(isPlan3dEnabled({ EXPO_PUBLIC_PLAN3D_ENABLED: '1' }), true);
});
