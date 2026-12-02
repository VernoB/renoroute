import {
  AI_IMAGE_COST_ESTIMATE_USD,
  AI_IMAGE_MAX_COST_USD_PER_IMAGE,
  TTS_VOICES,
  buildImageRequest,
  imageModelSlug,
  nearestAspectRatio,
  transcribeModelSlug,
  ttsModelSlug,
} from '../../../packages/shared/src/ai/models.ts';
import {
  autoRouterPlugin,
  isAiGenerationEnabled,
  selectModel,
  type AiEnv,
  type AiTask,
} from '../../../packages/shared/src/ai/tasks.ts';
import { BRAND } from '../../../packages/shared/src/config/brand.ts';

export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_STT_URL = 'https://openrouter.ai/api/v1/audio/transcriptions';
export const OPENROUTER_IMAGE_URL = 'https://openrouter.ai/api/v1/images';
export const OPENROUTER_TTS_URL = 'https://openrouter.ai/api/v1/audio/speech';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
};

export type FetchLike = (
  input: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal?: AbortSignal;
  },
) => Promise<Response>;

type ZodLike<T> = {
  safeParse: (
    value: unknown,
  ) => { success: true; data: T } | { success: false; error: { issues: { message?: string }[] } };
};

export type StructuredOk<T> = {
  ok: true;
  value: T;
  model: string;
  costUsd: number | null;
};

export type TransportErr = {
  ok: false;
  reason: 'disabled' | 'missing_key' | 'http_error' | 'timeout';
};

export type StructuredErr = TransportErr | { ok: false; reason: 'invalid_json' };

export type ImageOk = {
  ok: true;
  imageDataUrl: string;
  model: string;
  costUsd: number | null;
};

export type ImageErr = TransportErr | { ok: false; reason: 'model_unavailable' | 'billing' | 'policy' };

export type SpeechOk = { ok: true; audio: Uint8Array; model: string; costUsd: number | null };
export type SpeechErr = TransportErr;

export type TextOk = {
  ok: true;
  text: string;
  model: string;
  costUsd: number | null;
  seconds: number | null;
};

export type TextErr = TransportErr | { ok: false; reason: 'empty_text' };

function apiKey(env: AiEnv): string | undefined {
  const key = env.OPENROUTER_API_KEY?.trim() || env.AI_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

function headers(env: AiEnv): Record<string, string> | null {
  const key = apiKey(env);
  if (!key) {
    return null;
  }
  return {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': BRAND.websiteUrl,
    'X-Title': BRAND.name,
  };
}

function readCost(payload: unknown): number | null {
  if (typeof payload !== 'object' || payload === null || !('usage' in payload)) {
    return null;
  }
  const usage = (payload as { usage?: { cost?: unknown } }).usage;
  return typeof usage?.cost === 'number' && Number.isFinite(usage.cost) ? usage.cost : null;
}

function readModel(payload: unknown, fallback: string): string {
  if (typeof payload === 'object' && payload !== null && 'model' in payload) {
    const model = (payload as { model?: unknown }).model;
    if (typeof model === 'string' && model.length > 0) {
      return model;
    }
  }
  return fallback;
}

function readTextContent(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('choices' in payload)) {
    return null;
  }
  const choices = (payload as { choices?: { message?: { content?: unknown } }[] }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return null;
  }
  const texts = content
    .map((part) =>
      typeof part === 'object' && part !== null && 'text' in part
        ? String((part as { text?: unknown }).text ?? '')
        : '',
    )
    .filter((part) => part.length > 0);
  return texts.length > 0 ? texts.join('\n') : null;
}

function parseJsonContent(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  return JSON.parse(trimmed) as unknown;
}

function readImageDataUrl(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('choices' in payload)) {
    return null;
  }
  const message = (payload as { choices?: { message?: Record<string, unknown> }[] }).choices?.[0]
    ?.message;
  if (!message) {
    return null;
  }
  const images = message.images;
  if (Array.isArray(images)) {
    for (const image of images) {
      if (typeof image !== 'object' || image === null) {
        continue;
      }
      const url = (image as { image_url?: { url?: unknown } }).image_url?.url;
      if (typeof url === 'string' && url.startsWith('data:image/')) {
        return url;
      }
    }
  }
  const content = message.content;
  if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part !== 'object' || part === null) {
        continue;
      }
      const url = (part as { image_url?: { url?: unknown } }).image_url?.url;
      if (typeof url === 'string' && url.startsWith('data:image/')) {
        return url;
      }
    }
  }
  return null;
}

async function postChat(
  env: AiEnv,
  task: AiTask,
  body: Record<string, unknown>,
  fetchImpl: FetchLike,
  timeoutMs: number,
): Promise<{ ok: true; payload: unknown; model: string } | TransportErr> {
  if (!isAiGenerationEnabled(env)) {
    return { ok: false, reason: 'disabled' };
  }
  const requestHeaders = headers(env);
  if (!requestHeaders) {
    return { ok: false, reason: 'missing_key' };
  }
  const model = selectModel(task, env);
  const plugin = autoRouterPlugin(task, model);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({
        model,
        ...(plugin ? { plugins: [plugin] } : {}),
        ...body,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, reason: 'http_error' };
    }
    const payload: unknown = await response.json();
    return { ok: true, payload, model: readModel(payload, model) };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'http_error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateStructured<T>(
  schema: ZodLike<T>,
  messages: ChatMessage[],
  options: {
    task: AiTask;
    env?: AiEnv;
    fetchImpl?: FetchLike;
    timeoutMs?: number;
  },
): Promise<StructuredOk<T> | StructuredErr> {
  const env = options.env ?? {};
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 45_000;

  const first = await postChat(
    env,
    options.task,
    { messages, response_format: { type: 'json_object' } },
    fetchImpl,
    timeoutMs,
  );
  if (!first.ok) {
    return first;
  }
  const parsed = parseStructured(schema, first.payload);
  if (parsed) {
    return { ok: true, value: parsed, model: first.model, costUsd: readCost(first.payload) };
  }

  const retry = await postChat(
    env,
    options.task,
    {
      messages: [
        ...messages,
        {
          role: 'user',
          content: 'Return valid JSON only that matches the required schema. No markdown.',
        },
      ],
      response_format: { type: 'json_object' },
    },
    fetchImpl,
    timeoutMs,
  );
  if (!retry.ok) {
    return retry;
  }
  const retried = parseStructured(schema, retry.payload);
  if (!retried) {
    return { ok: false, reason: 'invalid_json' };
  }
  return { ok: true, value: retried, model: retry.model, costUsd: readCost(retry.payload) };
}

function parseStructured<T>(schema: ZodLike<T>, payload: unknown): T | null {
  const raw = readTextContent(payload);
  if (!raw) {
    return null;
  }
  try {
    const parsed = schema.safeParse(parseJsonContent(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function generateImage(options: {
  task?: Extract<AiTask, 'image_preview'>;
  messages?: ChatMessage[];
  prompt?: string;
  referenceDataUrl?: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
  env?: AiEnv;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  ownerId?: string;
}): Promise<ImageOk & { costAlert?: boolean } | ImageErr> {
  const env = options.env ?? {};
  if (!isImageEnabled(env)) {
    return { ok: false, reason: 'disabled' };
  }
  const prompt = options.prompt ?? textFromMessages(options.messages ?? []);
  if (!prompt) {
    return { ok: false, reason: 'model_unavailable' };
  }
  const reference = options.referenceDataUrl ?? imageFromMessages(options.messages ?? []);
  const aspect =
    options.aspectRatio ??
    nearestAspectRatio(options.width ?? 1024, options.height ?? 768);
  const userHash = await sha256Hex(options.ownerId ?? 'anonymous');
  const primary = await postImage(
    env,
    imageModelSlug(env, 'primary'),
    prompt,
    reference,
    aspect,
    userHash,
    options.fetchImpl ?? fetch,
    options.timeoutMs ?? 120_000,
  );
  if (
    primary.ok ||
    primary.reason === 'billing' ||
    primary.reason === 'policy' ||
    (primary.reason !== 'http_error' && primary.reason !== 'timeout')
  ) {
    return primary;
  }
  return postImage(
    env,
    imageModelSlug(env, 'fallback'),
    prompt,
    reference,
    aspect,
    userHash,
    options.fetchImpl ?? fetch,
    options.timeoutMs ?? 120_000,
  );
}

function isImageEnabled(env: AiEnv): boolean {
  if (!isAiGenerationEnabled(env)) {
    return false;
  }
  const raw = env.AI_IMAGE_PREVIEW_ENABLED;
  if (raw === undefined || raw.trim() === '') {
    return true;
  }
  return raw.trim().toLowerCase() !== 'false' && raw.trim() !== '0';
}

async function postImage(
  env: AiEnv,
  model: string,
  prompt: string,
  reference: string | null,
  aspectRatio: string,
  userHash: string,
  fetchImpl: FetchLike,
  timeoutMs: number,
): Promise<(ImageOk & { costAlert?: boolean }) | ImageErr> {
  const requestHeaders = headers(env);
  if (!requestHeaders) {
    return { ok: false, reason: 'missing_key' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(OPENROUTER_IMAGE_URL, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(
        buildImageRequest({
          model,
          prompt,
          aspectRatio,
          userHash,
          ...(reference ? { referenceDataUrl: reference } : {}),
        }),
      ),
      signal: controller.signal,
    });
    if (response.status === 402 || response.status === 403) {
      console.info('ai_image_billing_alert');
      return { ok: false, reason: 'billing' };
    }
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      if (isPolicyRefusal(payload)) {
        return { ok: false, reason: 'policy' };
      }
      return { ok: false, reason: response.status >= 500 ? 'http_error' : 'model_unavailable' };
    }
    const payload: unknown = await response.json();
    const imageDataUrl = readImagesApi(payload) ?? readImageDataUrl(payload);
    if (!imageDataUrl) {
      return { ok: false, reason: 'model_unavailable' };
    }
    const reported = readCost(payload);
    const costUsd = reported ?? AI_IMAGE_COST_ESTIMATE_USD;
    const cap = numberEnv(env, 'AI_IMAGE_MAX_COST_USD_PER_IMAGE', AI_IMAGE_MAX_COST_USD_PER_IMAGE);
    return {
      ok: true,
      imageDataUrl,
      model: readModel(payload, model),
      costUsd,
      ...(costUsd > cap ? { costAlert: true } : {}),
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'http_error' };
  } finally {
    clearTimeout(timer);
  }
}

/** Returns model text. Never log the value — transcripts are personal information. */
export async function generateText(options: {
  task: Extract<AiTask, 'transcribe'>;
  messages: ChatMessage[];
  env?: AiEnv;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): Promise<TextOk | TextErr> {
  const result = await postChat(
    options.env ?? {},
    options.task,
    { messages: options.messages },
    options.fetchImpl ?? fetch,
    options.timeoutMs ?? 45_000,
  );
  if (!result.ok) {
    return result;
  }
  return readGeneratedText(result);
}

/**
 * OpenRouter speech-to-text. Sends raw base64 audio, never a fabricated transcript.
 * Docs: https://openrouter.ai/docs/guides/overview/multimodal/stt
 */
export async function transcribeAudio(options: {
  audioBase64: string;
  format: string;
  language: 'fr' | 'en';
  env?: AiEnv;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): Promise<TextOk | TextErr> {
  const env = options.env ?? {};
  if (!isAiGenerationEnabled(env)) {
    return { ok: false, reason: 'disabled' };
  }
  if (options.audioBase64.trim().length === 0) {
    return { ok: false, reason: 'empty_text' };
  }
  const primary = await postTranscript(options, transcribeModelSlug(env, 'primary'));
  if (primary.ok || (primary.reason !== 'http_error' && primary.reason !== 'timeout')) {
    return primary;
  }
  return postTranscript(options, transcribeModelSlug(env, 'fallback'));
}

async function postTranscript(
  options: {
    audioBase64: string;
    format: string;
    language: 'fr' | 'en';
    env?: AiEnv;
    fetchImpl?: FetchLike;
    timeoutMs?: number;
  },
  model: string,
): Promise<TextOk | TextErr> {
  const env = options.env ?? {};
  const requestHeaders = headers(env);
  if (!requestHeaders) {
    return { ok: false, reason: 'missing_key' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000);
  try {
    const response = await (options.fetchImpl ?? fetch)(OPENROUTER_STT_URL, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({
        model,
        language: options.language,
        response_format: 'json',
        input_audio: { data: options.audioBase64, format: options.format },
        ...(model.startsWith('mistralai/')
          ? { provider: { order: ['mistral/zdr', 'mistral/eu'], allow_fallbacks: false } }
          : {}),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, reason: response.status >= 500 ? 'http_error' : 'http_error' };
    }
    const payload: unknown = await response.json();
    const text =
      typeof payload === 'object' && payload !== null && 'text' in payload
        ? String((payload as { text?: unknown }).text ?? '').trim()
        : '';
    if (text.length === 0) {
      return { ok: false, reason: 'empty_text' };
    }
    const usage =
      typeof payload === 'object' && payload !== null && 'usage' in payload
        ? (payload as { usage?: { seconds?: unknown } }).usage
        : undefined;
    const seconds = typeof usage?.seconds === 'number' ? usage.seconds : null;
    return { ok: true, text, model: readModel(payload, model), costUsd: readCost(payload), seconds };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'http_error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesizeSpeech(options: {
  text: string;
  locale: 'fr' | 'en';
  env?: AiEnv;
  fetchImpl?: FetchLike;
}): Promise<SpeechOk | SpeechErr> {
  const env = options.env ?? {};
  if (!isAiGenerationEnabled(env)) {
    return { ok: false, reason: 'disabled' };
  }
  const primary = await postSpeech(options, ttsModelSlug(env, 'primary'));
  if (primary.ok || (primary.reason !== 'http_error' && primary.reason !== 'timeout')) {
    return primary;
  }
  return postSpeech(options, ttsModelSlug(env, 'fallback'));
}

async function postSpeech(
  options: { text: string; locale: 'fr' | 'en'; env?: AiEnv; fetchImpl?: FetchLike },
  model: string,
): Promise<SpeechOk | SpeechErr> {
  const requestHeaders = headers(options.env ?? {});
  if (!requestHeaders) {
    return { ok: false, reason: 'missing_key' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await (options.fetchImpl ?? fetch)(OPENROUTER_TTS_URL, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({
        model,
        input: options.text.slice(0, 240),
        voice: TTS_VOICES[options.locale],
        response_format: 'mp3',
        provider: { order: ['mistral/zdr', 'mistral/eu'], allow_fallbacks: false },
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, reason: 'http_error' };
    }
    const audio = new Uint8Array(await response.arrayBuffer());
    if (audio.byteLength === 0) {
      return { ok: false, reason: 'http_error' };
    }
    return { ok: true, audio, model, costUsd: null };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'http_error' };
  } finally {
    clearTimeout(timer);
  }
}

function textFromMessages(messages: ChatMessage[]): string {
  return messages
    .map((message) => {
      if (typeof message.content === 'string') {
        return message.content;
      }
      return message.content
        .filter((part) => part.type === 'text')
        .map((part) => (part.type === 'text' ? part.text : ''))
        .join(' ');
    })
    .join('\n')
    .trim();
}

function imageFromMessages(messages: ChatMessage[]): string | null {
  for (const message of messages) {
    if (typeof message.content === 'string') {
      continue;
    }
    for (const part of message.content) {
      if (part.type === 'image_url') {
        return part.image_url.url;
      }
    }
  }
  return null;
}

function readImagesApi(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    return null;
  }
  const data = (payload as { data?: unknown }).data;
  const first = Array.isArray(data) ? data[0] : null;
  if (!first || typeof first !== 'object' || !('b64_json' in first)) {
    return null;
  }
  const b64 = (first as { b64_json?: unknown; media_type?: unknown }).b64_json;
  if (typeof b64 !== 'string' || b64.length === 0) {
    return null;
  }
  const media = (first as { media_type?: unknown }).media_type;
  const type = typeof media === 'string' ? media : 'image/jpeg';
  return `data:${type};base64,${b64}`;
}

function isPolicyRefusal(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? '').toLowerCase();
  return text.includes('content_policy') || text.includes('moderation');
}

function numberEnv(env: AiEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function readGeneratedText(result: { payload: unknown; model: string }): TextOk | TextErr {
  const text = readTextContent(result.payload)?.trim() ?? '';
  if (text.length === 0) {
    return { ok: false, reason: 'empty_text' };
  }
  return { ok: true, text, model: result.model, costUsd: readCost(result.payload), seconds: null };
}
