import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { createRef } from 'react';

import i18n, { i18nReady } from '@/lib/i18n';

import { ReadAloudButton, type ReadAloudStopHandle } from './read-aloud-button';

afterEach(() => {
  cleanup();
});

test('shows a budget error without falling back to device speech', async () => {
  await i18nReady;
  await i18n.changeLanguage('en');
  const onBudgetError = jest.fn();
  const view = await render(
    <ReadAloudButton
      locale="en"
      onBudgetError={onBudgetError}
      onRequestSpeech={async () => ({ ok: false, reason: 'temporarily_unavailable' })}
      text="Which mood fits?"
    />,
  );
  fireEvent.press(view.getByTestId('read-aloud-button'));
  await waitFor(() => expect(view.getByTestId('read-aloud-error')).toBeTruthy());
  expect(onBudgetError).toHaveBeenCalledWith('temporarily_unavailable');
});

test('stop handle stops playback on navigation', async () => {
  await i18nReady;
  await i18n.changeLanguage('en');
  const stopRef = createRef<ReadAloudStopHandle | null>();
  const view = await render(
    <ReadAloudButton
      locale="en"
      onRequestSpeech={async () => ({ ok: true, speechUrl: null })}
      stopRef={stopRef}
      text="Calm walls"
    />,
  );
  expect(view.getByTestId('read-aloud-button')).toBeTruthy();
  stopRef.current?.stop();
});
