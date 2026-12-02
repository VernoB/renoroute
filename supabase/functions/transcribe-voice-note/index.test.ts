import { transcribeVoiceNote, type TranscribeStore } from './index.ts';

const consentAiAt = '2026-10-22T12:00:00.000Z';
const ownerId = '11111111-1111-4111-8111-111111111111';

function store(audio = 'aGVsbG8=', removed = true): TranscribeStore & { removedPath: string | null; calls: string[] } {
  const state = { removedPath: null as string | null, calls: [] as string[], spent: 0 };
  return {
    removedPath: null,
    calls: state.calls,
    async recentCount() {
      return 0;
    },
    async spendTodayUsd() {
      return state.spent;
    },
    async record() {
      state.calls.push('record');
    },
    async download() {
      state.calls.push('download');
      return { base64: audio, format: 'm4a', byteLength: 5 };
    },
    async remove(path) {
      state.removedPath = path;
      this.removedPath = path;
      return removed;
    },
  };
}

function mockTranscript(text: string, seen: { body: string | null }) {
  return (_url: string, init: { body: string }) => {
    seen.body = init.body;
    return Promise.resolve(
      new Response(JSON.stringify({ text, model: 'openai/whisper-large-v3', usage: { cost: 0.001 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  };
}

Deno.test('refuses transcription without AI consent', async () => {
  const result = await transcribeVoiceNote(
    { locale: 'fr', durationSeconds: 30, storagePath: `${ownerId}/note.m4a` },
    { env: { AI_API_KEY: 'replace-me' }, consentAiAt: null, ownerId, store: store() },
  );
  if (result.ok || result.reason !== 'no_consent') {
    throw new Error('expected no_consent');
  }
});

Deno.test('rejects a voice note longer than two minutes', async () => {
  const result = await transcribeVoiceNote(
    { locale: 'en', durationSeconds: 121, storagePath: `${ownerId}/note.m4a` },
    { env: { AI_API_KEY: 'replace-me' }, consentAiAt, ownerId, store: store() },
  );
  if (result.ok || result.reason !== 'too_long') {
    throw new Error('expected too_long');
  }
});

Deno.test('sends the audio bytes and does not invent a transcript when audio is empty', async () => {
  let called = false;
  const empty = store('');
  const result = await transcribeVoiceNote(
    { locale: 'fr', durationSeconds: 12, storagePath: `${ownerId}/note.m4a` },
    {
      env: { AI_API_KEY: 'replace-me' },
      consentAiAt,
      ownerId,
      store: empty,
      fetchImpl: () => {
        called = true;
        return Promise.resolve(new Response('{}', { status: 200 }));
      },
    },
  );
  if (result.ok || result.reason !== 'invalid' || called) {
    throw new Error('expected invalid without calling the model');
  }
});

Deno.test('posts audio to the speech endpoint and deletes it', async () => {
  const seen = { body: null as string | null };
  const bucket = store();
  const result = await transcribeVoiceNote(
    { locale: 'en', durationSeconds: 20, storagePath: `${ownerId}/note.m4a` },
    {
      env: { AI_API_KEY: 'replace-me', AI_TRANSCRIBE_MODEL: 'openai/whisper-large-v3' },
      consentAiAt,
      ownerId,
      store: bucket,
      fetchImpl: mockTranscript('windows feel drafty', seen),
    },
  );
  if (!result.ok || result.transcript !== 'windows feel drafty' || result.audioDeleted !== true) {
    throw new Error('expected transcript');
  }
  if (!seen.body?.includes('aGVsbG8=') || !seen.body.includes('/audio/transcriptions') && !seen.body.includes('input_audio')) {
    throw new Error(`audio was not sent: ${seen.body}`);
  }
  if (!seen.body.includes('input_audio')) {
    throw new Error('expected input_audio');
  }
});

Deno.test('rate limits transcription', async () => {
  const limited: TranscribeStore = {
    ...store(),
    recentCount: () => Promise.resolve(20),
  };
  const result = await transcribeVoiceNote(
    { locale: 'fr', durationSeconds: 10, storagePath: `${ownerId}/note.m4a` },
    { env: { AI_API_KEY: 'replace-me' }, consentAiAt, ownerId, store: limited },
  );
  if (result.ok || result.reason !== 'rate_limited') {
    throw new Error('expected rate_limited');
  }
});

Deno.test('refuses when the daily STT budget is already spent', async () => {
  let called = false;
  const overBudget: TranscribeStore = {
    ...store(),
    spendTodayUsd: () => Promise.resolve(2),
  };
  const result = await transcribeVoiceNote(
    { locale: 'fr', durationSeconds: 10, storagePath: `${ownerId}/note.m4a` },
    {
      env: { AI_API_KEY: 'replace-me', AI_STT_DAILY_BUDGET_USD: '2' },
      consentAiAt,
      ownerId,
      store: overBudget,
      fetchImpl: () => {
        called = true;
        return Promise.resolve(new Response('{}', { status: 200 }));
      },
    },
  );
  if (result.ok || result.reason !== 'temporarily_unavailable' || called) {
    throw new Error('expected temporarily_unavailable before the model call');
  }
});
