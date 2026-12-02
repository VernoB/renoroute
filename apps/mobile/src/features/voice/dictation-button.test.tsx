import { cleanup, fireEvent, render } from '@testing-library/react-native';

import i18n, { i18nReady } from '@/lib/i18n';

import { DictationButton } from './dictation-button';

jest.mock('./use-dictation', () => ({
  useDictation: () => ({
    phase: 'asking_permission',
    seconds: 0,
    supported: true,
    locale: 'fr',
    showRationale: jest.fn(),
    allowFromRationale: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
    deny: jest.fn(),
  }),
}));

afterEach(() => {
  cleanup();
});

test('shows the rationale sheet before the system prompt', async () => {
  await i18nReady;
  await i18n.changeLanguage('fr');
  const view = await render(
    <DictationButton appLocale="fr" onTranscript={() => undefined} voiceLanguage="auto" />,
  );
  expect(view.getByTestId('dictation-allow')).toBeTruthy();
  expect(view.getByText(/utilise le micro/i)).toBeTruthy();
  fireEvent.press(view.getByTestId('dictation-not-now'));
});
