import {
  isDeleteConfirmed,
  isGenerationSound,
  isVoiceLanguage,
  parseExportPayload,
  type AppLocale,
  type ExportPayload,
  type GenerationSound,
  type VoiceLanguagePreference,
} from '@renoroute/shared';

import {
  DEFAULT_GENERATION_SOUND,
  DEFAULT_VOICE_LANGUAGE,
  loadLocalPreferences,
  saveLocalPreferences,
  type AccountPreferences,
} from '@/features/account/account-preferences';
import { supabase } from '@/lib/supabase';

export type AccountSettings = AccountPreferences & {
  marketing: boolean;
  aiConsented: boolean;
};

export async function loadAccountSettings(): Promise<AccountSettings> {
  const local = await loadLocalPreferences();
  const fallback: AccountSettings = {
    marketing: false,
    aiConsented: false,
    voiceLanguage: local.voiceLanguage,
    generationSound: local.generationSound,
  };
  if (!supabase) {
    return fallback;
  }
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) {
    return fallback;
  }
  const { data } = await supabase
    .from('profiles')
    .select('consent_ai_at, consent_marketing, voice_language, generation_sound')
    .eq('id', userId)
    .maybeSingle();
  const voiceLanguage =
    data?.voice_language && isVoiceLanguage(data.voice_language)
      ? data.voice_language
      : local.voiceLanguage;
  const generationSound =
    data?.generation_sound && isGenerationSound(data.generation_sound)
      ? data.generation_sound
      : local.generationSound;
  await saveLocalPreferences({ voiceLanguage, generationSound });
  return {
    marketing: data?.consent_marketing === true,
    aiConsented: data?.consent_ai_at != null,
    voiceLanguage,
    generationSound,
  };
}

export async function persistAccountPatch(patch: {
  preferred_locale?: AppLocale;
  consent_ai_at?: null;
  consent_marketing?: boolean;
  voice_language?: VoiceLanguagePreference;
  generation_sound?: GenerationSound;
}): Promise<boolean> {
  if (patch.voice_language || patch.generation_sound) {
    await saveLocalPreferences({
      voiceLanguage: patch.voice_language,
      generationSound: patch.generation_sound,
    });
  }
  if (!supabase) {
    return Boolean(patch.voice_language || patch.generation_sound);
  }
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) {
    return Boolean(patch.voice_language || patch.generation_sound);
  }
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  return error === null;
}

export async function signOutAccount(): Promise<void> {
  await supabase?.auth.signOut();
}

export async function requestDataExport(): Promise<ExportPayload | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.functions.invoke('export-my-data');
  if (error || !data || typeof data !== 'object') {
    return null;
  }
  const body = data as { ok?: boolean; payload?: unknown };
  const parsed = body.ok === true ? parseExportPayload(body.payload) : { ok: false as const };
  return parsed.ok ? parsed.value : null;
}

export async function requestAccountDelete(
  confirmation: string,
  locale: AppLocale,
): Promise<'ok' | 'mismatch' | 'failed'> {
  if (!isDeleteConfirmed(confirmation, locale)) {
    return 'mismatch';
  }
  if (!supabase) {
    return 'failed';
  }
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: { confirmation, locale },
  });
  if (error || !data || typeof data !== 'object') {
    return 'failed';
  }
  return (data as { ok?: boolean }).ok === true ? 'ok' : 'failed';
}

export { DEFAULT_GENERATION_SOUND, DEFAULT_VOICE_LANGUAGE };
