import {
  appendTranscript,
  reduceDictation,
  resolveVoiceLanguage,
  type DictationPhase,
  type VoiceLanguagePreference,
} from '@renoroute/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';
import { supabase } from '@/lib/supabase';
import { isWebRecordingSupported, startWebRecorder, type WebRecorderSession } from './web-recorder';

export type UseDictationOptions = {
  appLocale: 'fr' | 'en';
  voiceLanguage?: VoiceLanguagePreference;
  onTranscript: (text: string) => void;
  currentText?: string;
};

type NativeRecorder = {
  prepareToRecordAsync: (options?: Record<string, unknown>) => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
  uri: string | null;
};

export function useDictation(options: UseDictationOptions) {
  const [phase, setPhase] = useState<DictationPhase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [supported, setSupported] = useState(Platform.OS !== 'web' || isWebRecordingSupported());
  const nativeRef = useRef<NativeRecorder | null>(null);
  const webRef = useRef<WebRecorderSession | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const locale = resolveVoiceLanguage(options.voiceLanguage ?? 'auto', options.appLocale);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setSupported(isWebRecordingSupported());
    }
  }, []);

  useEffect(() => {
    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current);
      }
    };
  }, []);

  const clearTick = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  const startTick = useCallback(() => {
    clearTick();
    const started = Date.now();
    tickRef.current = setInterval(() => {
      const next = Math.floor((Date.now() - started) / 1000);
      setSeconds(next);
      setPhase((current) => {
        const reduced = reduceDictation(current, { type: 'tick', seconds: next });
        if (reduced === 'too_long') {
          clearTick();
        }
        return reduced;
      });
    }, 250);
  }, []);

  const reset = useCallback(() => {
    clearTick();
    setSeconds(0);
    setPhase('idle');
    nativeRef.current = null;
    webRef.current = null;
  }, []);

  const uploadAndTranscribe = useCallback(
    async (bytes: ArrayBuffer, contentType: string, extension: string, durationSeconds: number) => {
      if (!supabase) {
        setPhase('error');
        return;
      }
      const { data: session } = await supabase.auth.getSession();
      const uid = session.session?.user.id;
      if (!uid) {
        setPhase('error');
        return;
      }
      const path = `${uid}/${cryptoRandom()}.${extension}`;
      const mime = contentType.split(';')[0] ?? contentType;
      setPhase('uploading');
      const uploaded = await supabase.storage.from('voice-notes').upload(path, bytes, {
        contentType: mime,
        upsert: false,
      });
      if (uploaded.error) {
        setPhase('error');
        return;
      }
      setPhase('transcribing');
      const { data, error } = await supabase.functions.invoke('transcribe-voice-note', {
        body: {
          storagePath: path,
          locale,
          durationSeconds,
          deleteAfterTranscribe: true,
        },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        setPhase('error');
        return;
      }
      const transcript =
        typeof (data as { transcript?: unknown }).transcript === 'string'
          ? (data as { transcript: string }).transcript
          : '';
      options.onTranscript(appendTranscript(options.currentText ?? '', transcript));
      setPhase('done');
    },
    [locale, options],
  );

  const beginRecording = useCallback(async () => {
    setPhase('recording');
    setSeconds(0);
    startTick();
    if (Platform.OS === 'web') {
      const session = await startWebRecorder();
      if (!session) {
        clearTick();
        setPhase('error');
        return;
      }
      webRef.current = session;
      return;
    }
    const audio = await loadOptionalModule('ExpoAudio', () => import('expo-audio'));
    if (!audio) {
      clearTick();
      setPhase('error');
      return;
    }
    await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    const preset = {
      ...audio.RecordingPresets.HIGH_QUALITY,
      sampleRate: 16000,
      numberOfChannels: 1,
      bitRate: 32000,
      extension: '.m4a',
    };
    try {
      const recorder = new audio.AudioRecorder(preset);
      await recorder.prepareToRecordAsync();
      recorder.record();
      nativeRef.current = recorder;
    } catch {
      try {
        const fallback = {
          ...audio.RecordingPresets.HIGH_QUALITY,
          sampleRate: 22050,
          numberOfChannels: 1,
          bitRate: 32000,
          extension: '.m4a',
        };
        const recorder = new audio.AudioRecorder(fallback);
        await recorder.prepareToRecordAsync();
        recorder.record();
        nativeRef.current = recorder;
      } catch {
        clearTick();
        setPhase('error');
      }
    }
  }, [startTick]);

  const showRationale = useCallback(() => {
    if (Platform.OS === 'web' && !isWebRecordingSupported()) {
      setSupported(false);
      return;
    }
    setPhase('asking_permission');
  }, []);

  const allowFromRationale = useCallback(async () => {
    if (Platform.OS === 'web') {
      await beginRecording();
      return;
    }
    const audio = await loadOptionalModule('ExpoAudio', () => import('expo-audio'));
    if (!audio?.AudioModule?.requestRecordingPermissionsAsync) {
      setPhase('error');
      return;
    }
    const permission = await audio.AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setPhase('denied');
      return;
    }
    await beginRecording();
  }, [beginRecording]);

  const stop = useCallback(async () => {
    clearTick();
    const duration = seconds;
    const next = reduceDictation(phase, { type: 'stop', seconds: duration });
    setPhase(next);
    if (next === 'too_short' || next === 'too_long') {
      return;
    }
    if (Platform.OS === 'web') {
      const recording = await webRef.current?.stop();
      webRef.current = null;
      if (!recording) {
        setPhase('error');
        return;
      }
      const buffer = await recording.blob.arrayBuffer();
      await uploadAndTranscribe(
        buffer,
        recording.mimeType,
        recording.extension,
        recording.durationSeconds,
      );
      return;
    }
    const recorder = nativeRef.current;
    nativeRef.current = null;
    if (!recorder) {
      setPhase('error');
      return;
    }
    await recorder.stop();
    const audio = await loadOptionalModule('ExpoAudio', () => import('expo-audio'));
    await audio?.setAudioModeAsync?.({ allowsRecording: false });
    const uri = recorder.uri;
    if (!uri) {
      setPhase('error');
      return;
    }
    const response = await fetch(uri);
    const buffer = await response.arrayBuffer();
    await uploadAndTranscribe(buffer, 'audio/mp4', 'm4a', duration);
  }, [phase, seconds, uploadAndTranscribe]);

  return {
    phase,
    seconds,
    supported,
    locale,
    showRationale,
    allowFromRationale,
    stop,
    reset,
    deny: () => setPhase('denied'),
  };
}

function cryptoRandom(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
