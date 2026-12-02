import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isConfiguratorEnabled, isStudioEnabled } from './flags.ts';

test('studio and configurator stay off unless the public flag is 1', () => {
  assert.equal(isStudioEnabled({}), false);
  assert.equal(isStudioEnabled({ EXPO_PUBLIC_STUDIO_ENABLED: '0' }), false);
  assert.equal(isStudioEnabled({ EXPO_PUBLIC_STUDIO_ENABLED: '1' }), true);
  assert.equal(isConfiguratorEnabled({ EXPO_PUBLIC_CONFIGURATOR_ENABLED: '1' }), true);
});
