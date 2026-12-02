import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  isGenerationSound,
  isVoiceLanguage,
  type GenerationSound,
  type VoiceLanguagePreference,
} from '@renoroute/shared';
import { BRAND } from '@renoroute/shared/config/brand';

const VOICE_KEY = `${BRAND.slug}.voice_language`;
const SOUND_KEY = `${BRAND.slug}.generation_sound`;

export const DEFAULT_VOICE_LANGUAGE: VoiceLanguagePreference = 'auto';
export const DEFAULT_GENERATION_SOUND: GenerationSound = 'tone_1';

export type AccountPreferences = {
  voiceLanguage: VoiceLanguagePreference;
  generationSound: GenerationSound;
};

export async function loadLocalPreferences(): Promise<AccountPreferences> {
  try {
    const [voice, sound] = await Promise.all([
      AsyncStorage.getItem(VOICE_KEY),
      AsyncStorage.getItem(SOUND_KEY),
    ]);
    return {
      voiceLanguage: voice && isVoiceLanguage(voice) ? voice : DEFAULT_VOICE_LANGUAGE,
      generationSound: sound && isGenerationSound(sound) ? sound : DEFAULT_GENERATION_SOUND,
    };
  } catch {
    return {
      voiceLanguage: DEFAULT_VOICE_LANGUAGE,
      generationSound: DEFAULT_GENERATION_SOUND,
    };
  }
}

export async function saveLocalPreferences(patch: Partial<AccountPreferences>): Promise<void> {
  try {
    if (patch.voiceLanguage) {
      await AsyncStorage.setItem(VOICE_KEY, patch.voiceLanguage);
    }
    if (patch.generationSound) {
      await AsyncStorage.setItem(SOUND_KEY, patch.generationSound);
    }
  } catch {
    // Expo Go can miss AsyncStorage; in-memory UI state still applies.
  }
}
