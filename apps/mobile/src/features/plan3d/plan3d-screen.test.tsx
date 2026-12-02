import { cleanup, render } from '@testing-library/react-native';

import i18n, { i18nReady } from '@/lib/i18n';

import { Plan3dScreen } from './plan3d-screen';

afterEach(() => {
  cleanup();
});

test('flag off hides the plan3d screen', async () => {
  await i18nReady;
  await i18n.changeLanguage('en');
  const view = await render(<Plan3dScreen enabled={false} />);
  expect(view.queryByTestId('plan3d-screen')).toBeNull();
});

test('2d fallback renders without a native gl module', async () => {
  await i18nReady;
  await i18n.changeLanguage('en');
  const view = await render(<Plan3dScreen enabled />);
  expect(view.getByTestId('plan3d-floor-2d')).toBeTruthy();
});
