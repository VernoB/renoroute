import { canGeneratePlan } from '../../../packages/shared/src/consent/plan-consent.ts';
import {
  MAX_VOICE_SECONDS,
  parseTranscribeInput,
} from '../../../packages/shared/src/ai/transcription.ts';
import { transcribeAudio, type FetchLike } from '../_shared/ai-client.ts';

const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const TRANSCRIBE_DAILY_LIMIT = 20;

export type TranscribeVoiceNoteOk = {
  ok: true;
  transcript: string;
  audioDeleted: boolean;
};

export type TranscribeVoiceNoteErr = {
  ok: false;
  reason:
    | 'no_consent'
    | 'too_long'
    | 'invalid'
    | 'disabled'
    | 'error'
    | 'rate_limited'
    | 'temporarily_unavailable';
};

export type TranscribeVoiceNoteResult = TranscribeVoiceNoteOk | TranscribeVoiceNoteErr;

export type TranscribeAudio = {
  base64: string;
  format: string;
  byteLength: number;
};

export type TranscribeStore = {
  recentCount: (ownerId: string) => Promise<number>;
  spendTodayUsd: () => Promise<number>;
  record: (
    ownerId: string,
    usage?: { seconds: number | null; cost: number | null; kind: 'stt' },
  ) => Promise<void>;
  download: (ownerId: string, storagePath: string) => Promise<TranscribeAudio | null>;
  remove: (storagePath: string) => Promise<boolean>;
};

export type TranscribeVoiceNoteDeps = {
  env: Record<string, string | undefined>;
  consentAiAt: string | null;
  ownerId?: string | null;
  fetchImpl?: FetchLike;
  store?: TranscribeStore;
};

export function transcribeVoiceNoteHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export async function transcribeVoiceNote(
  body: unknown,
  deps: TranscribeVoiceNoteDeps,
): Promise<TranscribeVoiceNoteResult> {
  if (!canGeneratePlan({ consentAiAt: deps.consentAiAt })) {
    return { ok: false, reason: 'no_consent' };
  }
  const parsed = parseTranscribeInput(body);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  if (parsed.value.durationSeconds > MAX_VOICE_SECONDS) {
    return { ok: false, reason: 'too_long' };
  }
  const ownerId = deps.ownerId ?? null;
  const storagePath = typeof body === 'object' && body !== null && 'storagePath' in body
    ? (body as { storagePath?: unknown }).storagePath
    : undefined;
  if (!ownerId || typeof storagePath !== 'string' || !storagePath.startsWith(`${ownerId}/`)) {
    return { ok: false, reason: 'invalid' };
  }
  if (!deps.store) {
    return { ok: false, reason: 'invalid' };
  }
  const limit = numberEnv(
    deps.env,
    deps.env.TRANSCRIBE_DAILY_LIMIT ? 'TRANSCRIBE_DAILY_LIMIT' : 'STUDIO_TRANSCRIBE_PER_DAY',
    TRANSCRIBE_DAILY_LIMIT,
  );
  const recent = await deps.store.recentCount(ownerId);
  if (recent >= limit) {
    return { ok: false, reason: 'rate_limited' };
  }
  const audio = await deps.store.download(ownerId, storagePath);
  if (!audio || audio.byteLength === 0 || audio.byteLength > MAX_AUDIO_BYTES || audio.base64.trim().length === 0) {
    return { ok: false, reason: 'invalid' };
  }
  const budget = numberEnv(deps.env, 'AI_STT_DAILY_BUDGET_USD', 2);
  const spent = await deps.store.spendTodayUsd();
  if (spent >= budget) {
    return { ok: false, reason: 'temporarily_unavailable' };
  }
  let generated: Awaited<ReturnType<typeof transcribeAudio>> = { ok: false, reason: 'http_error' };
  let deleted = false;
  try {
    generated = await transcribeAudio({
      audioBase64: audio.base64,
      format: audio.format,
      language: parsed.value.locale,
      env: deps.env,
      fetchImpl: deps.fetchImpl,
    });
  } finally {
    deleted = await deps.store.remove(storagePath);
  }
  if (!generated.ok) {
    return { ok: false, reason: generated.reason === 'disabled' ? 'disabled' : 'error' };
  }
  await deps.store.record(ownerId, {
    seconds: generated.seconds,
    cost: generated.costUsd,
    kind: 'stt',
  });
  return { ok: true, transcript: generated.text, audioDeleted: deleted };
}

function numberEnv(env: Record<string, string | undefined>, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function transcribeVoiceNoteResponse(result: TranscribeVoiceNoteResult): Response {
  return Response.json(result, { headers: transcribeVoiceNoteHeaders() });
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      return transcribeVoiceNoteResponse({ ok: false, reason: 'invalid' });
    }
    const { serveTranscribe } = await import('./live.ts');
    return transcribeVoiceNoteResponse(await serveTranscribe(request, body));
  });
}
