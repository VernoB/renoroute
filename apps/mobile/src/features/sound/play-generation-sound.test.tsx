import { shouldPlayGenerationSound } from '@renoroute/shared';

import { playGenerationSound } from './play-generation-sound';

jest.mock('@/lib/optional-native', () => ({
  loadOptionalModule: jest.fn(async () => null),
}));

describe('playGenerationSound', () => {
  test('Off plays nothing', async () => {
    expect(shouldPlayGenerationSound('off')).toBe(false);
    await expect(playGenerationSound('off', { unlocked: true, appState: 'active' })).resolves.toBe(
      'silent',
    );
  });

  test('background without permission does not notify', async () => {
    await expect(
      playGenerationSound('tone_1', {
        appState: 'background',
        notificationPermission: 'denied',
      }),
    ).resolves.toBe('skipped');
  });

  test('background with granted permission attempts notification path', async () => {
    await expect(
      playGenerationSound('tone_2', {
        appState: 'background',
        notificationPermission: 'granted',
        locale: 'en',
      }),
    ).resolves.toMatch(/^(notified|skipped)$/);
  });
});
