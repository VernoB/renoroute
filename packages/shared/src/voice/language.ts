export const VOICE_LANGUAGES = ['auto', 'fr', 'en'] as const;

export type VoiceLanguagePreference = (typeof VOICE_LANGUAGES)[number];

export function isVoiceLanguage(value: string): value is VoiceLanguagePreference {
  return (VOICE_LANGUAGES as readonly string[]).includes(value);
}

export function resolveVoiceLanguage(
  preference: VoiceLanguagePreference,
  appLocale: 'fr' | 'en',
): 'fr' | 'en' {
  return preference === 'auto' ? appLocale : preference;
}

export function ttsVoice(locale: 'fr' | 'en'): 'fr_marie_neutral' | 'en_paul_neutral' {
  return locale === 'en' ? 'en_paul_neutral' : 'fr_marie_neutral';
}
