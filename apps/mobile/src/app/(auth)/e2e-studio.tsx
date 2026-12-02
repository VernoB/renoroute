import { Redirect, useLocalSearchParams } from 'expo-router';

import type { StudioClient } from '@/features/studio/studio-client';
import { StudioScreen } from '@/features/studio/studio-screen';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

const client = (mode?: string): StudioClient => ({
  async start() {
    return {
      ok: true,
      sessionId: 'e2e-session',
      questions: [
        { id: 'style', text: 'Which mood should the room keep?', options: ['Calm', 'Bold'] },
        { id: 'keep', text: 'What should stay as it is?' },
      ],
    };
  },
  async answer() {
    return { ok: true };
  },
  async generate() {
    if (mode === 'empty') {
      return { ok: false, reason: 'insufficient_credits' };
    }
    return {
      ok: true,
      balance: 1,
      images: [{ id: 'img-1', status: 'succeeded', signedUrl: null }],
    };
  },
  async get() {
    return {
      ok: true,
      balance: 1,
      images: [{ id: 'img-1', status: 'succeeded', signedUrl: null }],
    };
  },
  async select() {
    return { ok: true };
  },
  async speak() {
    return { ok: true, speechUrl: null };
  },
});

export default function E2eStudioRoute() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }
  return (
    <StudioScreen
      client={client(mode)}
      locale="en"
      photos={[{ id: 'photo-1', label: 'Kitchen photo' }]}
    />
  );
}
