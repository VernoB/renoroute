import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text, View } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';

export type ReadAloudStopHandle = { stop: () => void };

export function ReadAloudButton({
  text,
  locale,
  speechUrl,
  onRequestSpeech,
  autoPlay = false,
  stopRef,
  onBudgetError,
}: {
  text: string;
  locale: 'fr' | 'en';
  speechUrl?: string | null;
  onRequestSpeech?: () => Promise<
    { ok: true; speechUrl: string | null } | { ok: false; reason: string }
  >;
  autoPlay?: boolean;
  stopRef?: MutableRefObject<ReadAloudStopHandle | null>;
  onBudgetError?: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const audioRef = useRef<{ pause?: () => void; remove?: () => void } | null>(null);
  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechRef = useRef<{ stop?: () => void } | null>(null);

  const stop = () => {
    audioRef.current?.pause?.();
    audioRef.current?.remove?.();
    audioRef.current = null;
    if (webAudioRef.current) {
      webAudioRef.current.pause();
      webAudioRef.current = null;
    }
    speechRef.current?.stop?.();
    speechRef.current = null;
    setPlaying(false);
  };

  useEffect(() => {
    if (stopRef) {
      stopRef.current = { stop };
    }
    return () => {
      stop();
      if (stopRef) {
        stopRef.current = null;
      }
    };
  }, [stopRef]);

  useEffect(() => {
    if (!autoPlay) {
      return;
    }
    void play();
  }, [autoPlay, text]);

  const speakDevice = async () => {
    const speech = await loadOptionalModule('ExpoSpeech', () => import('expo-speech'));
    if (!speech) {
      return;
    }
    speechRef.current = speech;
    const primary = locale === 'en' ? 'en-CA' : 'fr-CA';
    const fallback = locale === 'en' ? 'en-US' : 'fr-FR';
    try {
      speech.speak(text, { language: primary, onDone: () => setPlaying(false) });
    } catch {
      speech.speak(text, { language: fallback, onDone: () => setPlaying(false) });
    }
    setPlaying(true);
  };

  const playUrl = async (url: string) => {
    if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
      const element = new Audio(url);
      webAudioRef.current = element;
      setPlaying(true);
      element.onended = () => setPlaying(false);
      await element.play();
      return;
    }
    const audio = await loadOptionalModule('ExpoAudio', () => import('expo-audio'));
    if (!audio?.createAudioPlayer) {
      await speakDevice();
      return;
    }
    const player = audio.createAudioPlayer(url);
    audioRef.current = player;
    setPlaying(true);
    player.play();
  };

  const play = async () => {
    setErrorKey(null);
    try {
      if (speechUrl) {
        await playUrl(speechUrl);
        return;
      }
      if (onRequestSpeech) {
        const result = await onRequestSpeech();
        if (!result.ok) {
          if (result.reason === 'temporarily_unavailable' || result.reason === 'rate_limited') {
            setErrorKey(`studio.reasons.${result.reason}`);
            onBudgetError?.(result.reason);
            return;
          }
          await speakDevice();
          return;
        }
        if (result.speechUrl) {
          await playUrl(result.speechUrl);
          return;
        }
      }
      await speakDevice();
    } catch {
      await speakDevice();
    }
  };

  return (
    <View className="gap-1">
      <Pressable
        accessibilityRole="button"
        className="min-h-11 justify-center"
        onPress={() => {
          void (async () => {
            if (playing) {
              stop();
              return;
            }
            await play();
          })();
        }}
        testID="read-aloud-button"
      >
        <Text className="font-inter-semibold text-body text-primary-700">
          {playing ? t('voice.stopReading') : t('voice.readAloud')}
        </Text>
      </Pressable>
      <Text className="font-inter text-caption text-neutral-700">{t('voice.aiVoice')}</Text>
      {errorKey ? (
        <Text className="font-inter text-caption text-danger-700" testID="read-aloud-error">
          {t(errorKey)}
        </Text>
      ) : null}
    </View>
  );
}
