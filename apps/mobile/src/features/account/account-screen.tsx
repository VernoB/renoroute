import {
  GENERATION_SOUNDS,
  SUPPORTED_LOCALES,
  VOICE_LANGUAGES,
  type AppLocale,
  type GenerationSound,
  type VoiceLanguagePreference,
} from '@renoroute/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

export function AccountScreen({
  locale,
  marketing,
  aiConsented,
  version,
  exportState,
  onChangeLocale,
  onToggleMarketing,
  onWithdrawAi,
  onExport,
  onDelete,
  onSignOut,
  onOpenPrivacy,
  onOpenTerms,
  onManageSubscription,
  noticeKey,
  voiceLanguage,
  generationSound,
  onChangeVoiceLanguage,
  onChangeGenerationSound,
  onPreviewGenerationSound,
}: {
  locale: AppLocale;
  marketing: boolean;
  aiConsented: boolean;
  version: string;
  exportState: 'idle' | 'pending' | 'done' | 'error';
  onChangeLocale: (locale: AppLocale) => void;
  onToggleMarketing: () => void;
  onWithdrawAi: () => void;
  onExport: () => void;
  onDelete: () => void;
  onSignOut: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onManageSubscription?: () => void;
  noticeKey?: string | null;
  voiceLanguage?: VoiceLanguagePreference;
  generationSound?: GenerationSound;
  onChangeVoiceLanguage?: (value: VoiceLanguagePreference) => void;
  onChangeGenerationSound?: (value: GenerationSound) => void;
  onPreviewGenerationSound?: (value: Exclude<GenerationSound, 'off'>) => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-4 pb-8 pt-6"
      testID="account-screen"
    >
      <Text accessibilityRole="header" className="font-display text-h1 text-neutral-900">
        {t('account.title')}
      </Text>
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('account.language')}
      </Text>
      <View className="flex-row gap-2">
        {SUPPORTED_LOCALES.map((code) => (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected: locale === code }}
            className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-4 ${
              locale === code ? 'bg-primary-700' : 'bg-surface'
            }`}
            onPress={() => onChangeLocale(code)}
            testID={`account-locale-${code}`}
          >
            <Text
              className={`font-inter-semibold text-body ${
                locale === code ? 'text-white' : 'text-neutral-900'
              }`}
            >
              {t(`locale.${code}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text className="font-display-semibold text-h2 text-neutral-900">
        {t('account.consents')}
      </Text>
      <Text className="font-inter text-body text-neutral-700">
        {aiConsented ? t('account.aiOn') : t('account.aiOff')}
      </Text>
      {aiConsented ? (
        <ActionButton
          label={t('account.withdrawAi')}
          onPress={onWithdrawAi}
          testID="account-withdraw-ai"
        />
      ) : null}
      <Text className="font-inter text-body text-neutral-700">
        {marketing ? t('account.marketingOn') : t('account.marketingOff')}
      </Text>
      <ActionButton
        label={t('account.toggleMarketing')}
        onPress={onToggleMarketing}
        testID="account-toggle-marketing"
      />
      <ActionButton
        label={exportState === 'pending' ? t('account.exporting') : t('account.export')}
        onPress={onExport}
        testID="account-export"
      />
      {exportState === 'done' ? (
        <Text className="font-inter text-caption text-neutral-700">{t('account.exportDone')}</Text>
      ) : null}
      {exportState === 'error' ? (
        <Text className="font-inter text-caption text-danger-700">{t('account.exportError')}</Text>
      ) : null}
      <ActionButton label={t('account.privacy')} onPress={onOpenPrivacy} testID="account-privacy" />
      <ActionButton label={t('account.terms')} onPress={onOpenTerms} testID="account-terms" />
      {onManageSubscription ? (
        <ActionButton
          label={t('account.purchaseHistory')}
          onPress={onManageSubscription}
          testID="account-manage-subscription"
        />
      ) : null}
      {onChangeVoiceLanguage && voiceLanguage ? (
        <View className="gap-2">
          <Text className="font-display-semibold text-h2 text-neutral-900">
            {t('account.voiceLanguage')}
          </Text>
          <View className="flex-row gap-2">
            {VOICE_LANGUAGES.map((code) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityState={{ selected: voiceLanguage === code }}
                className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${
                  voiceLanguage === code ? 'bg-primary-700' : 'bg-surface'
                }`}
                onPress={() => onChangeVoiceLanguage(code)}
                testID={`account-voice-${code}`}
              >
                <Text
                  className={`font-inter-semibold text-body ${
                    voiceLanguage === code ? 'text-white' : 'text-neutral-900'
                  }`}
                >
                  {code === 'auto' ? t('account.voiceAuto') : t(`locale.${code}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {onChangeGenerationSound && generationSound ? (
        <View className="gap-2">
          <Text className="font-display-semibold text-h2 text-neutral-900">
            {t('account.generationSound')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {GENERATION_SOUNDS.map((code) => (
              <View key={code} className="flex-row items-center gap-1">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={code === 'off' ? t('account.soundOff') : t(`account.${code}`)}
                  accessibilityState={{ selected: generationSound === code }}
                  className={`min-h-[44px] items-center justify-center rounded-lg px-3 ${
                    generationSound === code ? 'bg-primary-700' : 'bg-surface'
                  }`}
                  onPress={() => onChangeGenerationSound(code)}
                  testID={`account-sound-${code}`}
                >
                  <Text
                    className={`font-inter-semibold text-body ${
                      generationSound === code ? 'text-white' : 'text-neutral-900'
                    }`}
                  >
                    {code === 'off' ? t('account.soundOff') : t(`account.${code}`)}
                  </Text>
                </Pressable>
                {onPreviewGenerationSound && generationSound !== 'off' && code !== 'off' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('account.previewSound')}
                    className="min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-surface px-2"
                    onPress={() => onPreviewGenerationSound(code)}
                    testID={`account-sound-preview-${code}`}
                  >
                    <Text className="font-inter-semibold text-caption text-neutral-900">
                      {t('account.previewSound')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {noticeKey ? (
        <Text className="font-inter text-body text-neutral-700">{t(noticeKey)}</Text>
      ) : null}
      <Text className="font-inter text-caption text-neutral-700">
        {t('account.version', { version })}
      </Text>
      <ActionButton label={t('account.signOut')} onPress={onSignOut} testID="account-sign-out" />
      <Pressable
        accessibilityRole="button"
        className="min-h-[44px] items-center justify-center rounded-lg bg-danger-700 px-4"
        onPress={onDelete}
        testID="account-delete"
      >
        <Text className="font-inter-semibold text-body text-white">{t('account.delete')}</Text>
      </Pressable>
    </ScrollView>
  );
}

function ActionButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-[44px] items-center justify-center rounded-lg bg-surface px-4"
      onPress={onPress}
      testID={testID}
    >
      <Text className="font-inter-semibold text-body text-neutral-900">{label}</Text>
    </Pressable>
  );
}
