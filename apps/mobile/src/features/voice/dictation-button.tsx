import { useTranslation } from 'react-i18next';
import { Linking, Modal, Pressable, Text, View } from 'react-native';

import { useDictation, type UseDictationOptions } from './use-dictation';

export function DictationButton(props: UseDictationOptions) {
  const { t } = useTranslation();
  const dictation = useDictation(props);
  if (!dictation.supported) {
    return null;
  }

  const label =
    dictation.phase === 'recording'
      ? t('voice.stop')
      : dictation.phase === 'uploading'
        ? t('voice.uploading')
        : dictation.phase === 'transcribing'
          ? t('voice.transcribing')
          : t('voice.record');

  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        className="min-h-12 items-center justify-center rounded-lg bg-surface px-4"
        disabled={dictation.phase === 'uploading' || dictation.phase === 'transcribing'}
        onPress={() => {
          if (dictation.phase === 'recording') {
            void dictation.stop();
            return;
          }
          if (
            dictation.phase === 'idle' ||
            dictation.phase === 'done' ||
            dictation.phase === 'error'
          ) {
            dictation.showRationale();
          }
        }}
        testID="dictation-button"
      >
        <Text className="font-inter-semibold text-body text-neutral-900">{label}</Text>
      </Pressable>
      {dictation.phase === 'recording' ? (
        <Text className="font-inter text-caption text-neutral-700" testID="dictation-timer">
          {t('voice.recording')} {t('voice.timerSeconds', { count: dictation.seconds })}
        </Text>
      ) : null}
      {dictation.phase === 'too_short' ? (
        <Text className="font-inter text-caption text-danger-700">{t('voice.tooShort')}</Text>
      ) : null}
      {dictation.phase === 'too_long' ? (
        <Text className="font-inter text-caption text-danger-700">{t('voice.tooLong')}</Text>
      ) : null}
      {dictation.phase === 'error' ? (
        <Pressable accessibilityRole="button" onPress={dictation.reset} testID="dictation-retry">
          <Text className="font-inter text-body text-primary-700">{t('voice.retry')}</Text>
        </Pressable>
      ) : null}
      {dictation.phase === 'denied' ? (
        <View className="gap-2">
          <Text className="font-inter text-body text-neutral-900">
            {t('voice.permission.deniedBody')}
          </Text>
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
            onPress={() => void Linking.openSettings()}
            testID="dictation-open-settings"
          >
            <Text className="font-inter-semibold text-body text-white">
              {t('voice.permission.allow')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <Modal transparent visible={dictation.phase === 'asking_permission'}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full gap-3 rounded-lg bg-background p-4">
            <Text className="font-display-semibold text-h2 text-neutral-900">
              {t('voice.permission.rationaleTitle')}
            </Text>
            <Text className="font-inter text-body text-neutral-700">
              {t('voice.permission.rationaleBody')}
            </Text>
            <Pressable
              accessibilityRole="button"
              className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
              onPress={() => void dictation.allowFromRationale()}
              testID="dictation-allow"
            >
              <Text className="font-inter-semibold text-body text-white">
                {t('voice.permission.allow')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              className="min-h-12 items-center justify-center rounded-lg bg-surface px-4"
              onPress={dictation.deny}
              testID="dictation-not-now"
            >
              <Text className="font-inter text-body text-neutral-900">
                {t('voice.permission.notNow')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Text className="font-inter text-caption text-neutral-700">{t('voice.privacy')}</Text>
    </View>
  );
}
