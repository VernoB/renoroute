import { shouldPlayGenerationSound, toneWav, type GenerationSound } from '@renoroute/shared';
import { AppState, Platform } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';

export type PlayGenerationSoundOptions = {
  unlocked?: boolean;
  appState?: string;
  notificationPermission?: 'granted' | 'denied' | 'undetermined' | null;
  locale?: 'fr' | 'en';
};

let webUnlocked = false;
let webContext: AudioContext | null = null;

export function unlockGenerationAudio(): void {
  webUnlocked = true;
  if (Platform.OS !== 'web' || typeof AudioContext === 'undefined') {
    return;
  }
  webContext ??= new AudioContext();
  if (webContext.state === 'suspended') {
    void webContext.resume();
  }
}

export function isGenerationAudioUnlocked(): boolean {
  return Platform.OS !== 'web' || webUnlocked;
}

export async function getNotificationPermission(): Promise<
  'granted' | 'denied' | 'undetermined' | null
> {
  const notifications = await loadNotifications();
  if (!notifications?.getPermissionsAsync) {
    return null;
  }
  try {
    const current = await notifications.getPermissionsAsync();
    if (current.granted) {
      return 'granted';
    }
    if (current.status === 'denied') {
      return 'denied';
    }
    return 'undetermined';
  } catch {
    return null;
  }
}

export async function playGenerationSound(
  value: GenerationSound,
  options: PlayGenerationSoundOptions = {},
): Promise<'played' | 'silent' | 'notified' | 'skipped'> {
  if (!shouldPlayGenerationSound(value)) {
    return 'silent';
  }
  const wav = toneWav(value);
  if (!wav) {
    return 'silent';
  }
  const state = options.appState ?? AppState.currentState;
  if (state !== 'active') {
    const permission = options.notificationPermission ?? (await getNotificationPermission());
    return notifyReady({ ...options, notificationPermission: permission });
  }
  if (Platform.OS === 'web') {
    if (!(options.unlocked ?? webUnlocked)) {
      return 'skipped';
    }
    await playWeb(wav);
    return 'played';
  }
  await playNative(wav);
  return 'played';
}

async function playNative(wav: Uint8Array): Promise<void> {
  const audio = await loadOptionalModule('ExpoAudio', () => import('expo-audio'));
  if (!audio) {
    return;
  }
  await audio.setAudioModeAsync({
    playsInSilentMode: false,
    interruptionMode: 'mixWithOthers',
  });
  const uri = `data:audio/wav;base64,${bytesToBase64(wav)}`;
  const player = audio.createAudioPlayer(uri);
  player.play();
}

async function playWeb(wav: Uint8Array): Promise<void> {
  if (typeof AudioContext === 'undefined') {
    return;
  }
  webContext ??= new AudioContext();
  if (webContext.state === 'suspended') {
    await webContext.resume();
  }
  const copy = wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
  const buffer = await webContext.decodeAudioData(copy as ArrayBuffer);
  const source = webContext.createBufferSource();
  source.buffer = buffer;
  source.connect(webContext.destination);
  source.start(0);
}

type NotificationsModule = {
  getPermissionsAsync: () => Promise<{ granted: boolean; status: string }>;
  scheduleNotificationAsync: (input: {
    content: { title: string; body: string };
    trigger: null;
  }) => Promise<string>;
};

async function loadNotifications(): Promise<NotificationsModule | null> {
  return loadOptionalModule('ExpoNotifications', () => import('expo-notifications'));
}

async function notifyReady(options: PlayGenerationSoundOptions): Promise<'notified' | 'skipped'> {
  // Local notifications are native-only; skip quietly on web.
  if (Platform.OS === 'web') {
    return 'skipped';
  }
  if (options.notificationPermission !== 'granted') {
    return 'skipped';
  }
  const notifications = await loadNotifications();
  if (!notifications) {
    return 'skipped';
  }
  const locale = options.locale === 'en' ? 'en' : 'fr';
  await notifications.scheduleNotificationAsync({
    content: {
      title: locale === 'en' ? 'Your image is ready.' : 'Votre image est prête.',
      body: '',
    },
    trigger: null,
  });
  return 'notified';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}
