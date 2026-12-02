import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GenerationSound, VoiceLanguagePreference } from '@renoroute/shared';
import { BRAND } from '@renoroute/shared/config/brand';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { loadAccountSettings } from '@/features/account/account-client';
import { isStudioEnabled } from '@/features/studio/flags';
import { createStudioClient } from '@/features/studio/studio-client';
import { StudioScreen } from '@/features/studio/studio-screen';
import { DictationButton } from '@/features/voice/dictation-button';
import { ReadAloudButton, type ReadAloudStopHandle } from '@/features/voice/read-aloud-button';
import { currentUserId, loadFirstHome } from '@/lib/homes';
import { supabase } from '@/lib/supabase';

const AUTO_READ_KEY = `${BRAND.slug}.studio_auto_read`;

export default function StudioRoute() {
  const router = useRouter();
  const { i18n, t } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'fr';
  const [photos, setPhotos] = useState<{ id: string; label: string }[]>([]);
  const [homeId, setHomeId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguagePreference>('auto');
  const [generationSound, setGenerationSound] = useState<GenerationSound>('tone_1');
  const [autoRead, setAutoRead] = useState(false);
  const stopRef = useRef<ReadAloudStopHandle | null>(null);
  const client = useMemo(() => createStudioClient(), []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        stopRef.current?.stop();
      };
    }, []),
  );

  useEffect(() => {
    void (async () => {
      const userId = await currentUserId();
      if (!userId || !supabase) {
        return;
      }
      const home = await loadFirstHome(userId);
      if (!home) {
        return;
      }
      setHomeId(home.row.id);
      const { data } = await supabase
        .from('home_photos')
        .select('id')
        .eq('home_id', home.row.id)
        .limit(12);
      setPhotos(
        (data ?? []).map((row, index) => ({
          id: row.id,
          label: t('studio.photoLabel', { count: index + 1 }),
        })),
      );
      const settings = await loadAccountSettings();
      const flag = process.env.EXPO_PUBLIC_VOICE_ENABLED === '1';
      setVoiceEnabled(flag && settings.aiConsented && isStudioEnabled());
      setVoiceLanguage(settings.voiceLanguage);
      setGenerationSound(settings.generationSound);
      try {
        const saved = await AsyncStorage.getItem(AUTO_READ_KEY);
        setAutoRead(saved === '1');
      } catch {
        setAutoRead(false);
      }
    })();
  }, [t]);

  const wrappedClient = useMemo(() => {
    const base = client;
    return {
      ...base,
      start: async (input: Parameters<typeof base.start>[0]) => {
        const result = await base.start({ ...input, homeId: homeId || input.homeId });
        if (result.ok) {
          setSessionId(result.sessionId);
        }
        return result;
      },
    };
  }, [client, homeId]);

  return (
    <StudioScreen
      autoRead={autoRead}
      client={wrappedClient}
      generationSound={generationSound}
      locale={locale}
      onBuyCredits={() => router.push('/(app)/credits' as Href)}
      onDictation={
        voiceEnabled
          ? (onTranscript) => (
              <DictationButton
                appLocale={locale}
                onTranscript={onTranscript}
                voiceLanguage={voiceLanguage}
              />
            )
          : undefined
      }
      onToggleAutoRead={() => {
        setAutoRead((current) => {
          const next = !current;
          void AsyncStorage.setItem(AUTO_READ_KEY, next ? '1' : '0').catch(() => undefined);
          return next;
        });
      }}
      photos={photos}
      readAloudSlot={
        voiceEnabled
          ? (questionId, text, isFirst) => (
              <ReadAloudButton
                autoPlay={autoRead && Boolean(isFirst)}
                locale={locale}
                onRequestSpeech={async () => {
                  if (!sessionId) {
                    return { ok: false, reason: 'error' };
                  }
                  const spoken = await client.speak(sessionId, questionId, locale);
                  if (!spoken.ok) {
                    return { ok: false, reason: spoken.reason };
                  }
                  return { ok: true, speechUrl: spoken.speechUrl };
                }}
                stopRef={stopRef}
                text={text}
              />
            )
          : undefined
      }
      voiceEnabled={voiceEnabled}
    />
  );
}
