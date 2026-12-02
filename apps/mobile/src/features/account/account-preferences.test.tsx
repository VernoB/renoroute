import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';

import i18n, { i18nReady } from '@/lib/i18n';

import { AccountScreen } from './account-screen';
import { saveLocalPreferences } from './account-preferences';

const play = jest.fn(async () => 'played' as const);

describe('account generation sound settings', () => {
  beforeEach(async () => {
    await i18nReady;
    await i18n.changeLanguage('en');
    await AsyncStorage.clear();
    play.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('persists the chosen tone locally', async () => {
    await saveLocalPreferences({ generationSound: 'tone_2' });
    const onChange = jest.fn();
    const view = await render(
      <AccountScreen
        aiConsented
        exportState="idle"
        generationSound="tone_1"
        locale="en"
        marketing={false}
        onChangeGenerationSound={onChange}
        onChangeLocale={() => undefined}
        onChangeVoiceLanguage={() => undefined}
        onDelete={() => undefined}
        onExport={() => undefined}
        onOpenPrivacy={() => undefined}
        onOpenTerms={() => undefined}
        onPreviewGenerationSound={() => {
          void play();
        }}
        onSignOut={() => undefined}
        onToggleMarketing={() => undefined}
        onWithdrawAi={() => undefined}
        version="0.0.0"
        voiceLanguage="auto"
      />,
    );
    fireEvent.press(view.getByTestId('account-sound-tone_3'));
    expect(onChange).toHaveBeenCalledWith('tone_3');
    fireEvent.press(view.getByTestId('account-sound-preview-tone_2'));
    await waitFor(() => expect(play).toHaveBeenCalled());
  });

  it('hides previews and plays nothing when Off is selected', async () => {
    const view = await render(
      <AccountScreen
        aiConsented
        exportState="idle"
        generationSound="off"
        locale="en"
        marketing={false}
        onChangeGenerationSound={() => undefined}
        onChangeLocale={() => undefined}
        onChangeVoiceLanguage={() => undefined}
        onDelete={() => undefined}
        onExport={() => undefined}
        onOpenPrivacy={() => undefined}
        onOpenTerms={() => undefined}
        onPreviewGenerationSound={() => {
          void play();
        }}
        onSignOut={() => undefined}
        onToggleMarketing={() => undefined}
        onWithdrawAi={() => undefined}
        version="0.0.0"
        voiceLanguage="auto"
      />,
    );
    expect(view.queryByTestId('account-sound-preview-tone_1')).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });
});
