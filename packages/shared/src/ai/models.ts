/** Pinned OpenRouter slugs. Checked 2026-12-01/02. Env may override a slug only. */

export const AI_MODELS_VERIFIED_AT = '2026-12-02';

export const IMAGE_PRIMARY_SLUG = 'openai/gpt-image-2.5-sunburst';
export const IMAGE_FALLBACK_SLUG = 'microsoft/mai-image-2.7';
export const STT_PRIMARY_SLUG = 'mistralai/voxtral-small-transcribe-3-0';
export const STT_FALLBACK_SLUG = 'openai/gpt-transcribe';
export const TTS_PRIMARY_SLUG = 'mistralai/voxtral-mini-tts-3-0';
export const TTS_FALLBACK_SLUG = 'mistralai/voxtral-mini-tts-2603';

export const WORST_CASE_IMAGE_COST_USD = 0.0645;
export const SESSION_ALLOWANCE_USD = 0.006;
export const FX_USD_CAD = 1.4265;
export const FX_DATE = '2026-12-01';
export const STORE_COMMISSION = 0.15;
export const CREDIT_MARGIN = 3;
export const AI_IMAGE_COST_ESTIMATE_USD = 0.065;
export const AI_IMAGE_MAX_COST_USD_PER_IMAGE = 0.1;

export const DECIDED_PACK_CENTS = {
  renoroute_credits_10: 499,
  renoroute_credits_30: 1299,
} as const;

export const PACK_FLOOR_CENTS = {
  renoroute_credits_10: 355,
  renoroute_credits_30: 1065,
} as const;

export type AiModelRole =
  | 'image_edit'
  | 'image_edit_fallback'
  | 'transcribe'
  | 'transcribe_fallback'
  | 'tts'
  | 'tts_fallback';

export type PinnedModel = {
  slug: string;
  role: AiModelRole;
  priceNote: string;
  sourceUrl: string;
  verifiedAt: string;
};

export const AI_MODELS: readonly PinnedModel[] = [
  {
    slug: IMAGE_PRIMARY_SLUG,
    role: 'image_edit',
    priceNote:
      'Pinned quality high. Typical 4:3 about $0.045. Worst 1:1 about $0.0615 before the 5.5% credit fee.',
    sourceUrl: 'https://openrouter.ai/openai/gpt-image-2.5-sunburst',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
  {
    slug: IMAGE_FALLBACK_SLUG,
    role: 'image_edit_fallback',
    priceNote: 'About $0.0348 for a 1024 output. Used only after a 5xx, 502, or timeout.',
    sourceUrl: 'https://openrouter.ai/microsoft/mai-image-2.7',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
  {
    slug: STT_PRIMARY_SLUG,
    role: 'transcribe',
    priceNote: '$0.000067/s public, about $0.000073/s on the pinned EU/ZDR route.',
    sourceUrl: 'https://openrouter.ai/mistralai/voxtral-small-transcribe-3-0',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
  {
    slug: STT_FALLBACK_SLUG,
    role: 'transcribe_fallback',
    priceNote: '$0.000075/s.',
    sourceUrl: 'https://openrouter.ai/openai/gpt-transcribe',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
  {
    slug: TTS_PRIMARY_SLUG,
    role: 'tts',
    priceNote:
      '$13 per 1M characters. French voice fr_marie_neutral. English voice en_paul_neutral.',
    sourceUrl: 'https://openrouter.ai/mistralai/voxtral-mini-tts-3-0',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
  {
    slug: TTS_FALLBACK_SLUG,
    role: 'tts_fallback',
    priceNote: 'Same voices as the primary. On-device speech is the last fallback.',
    sourceUrl: 'https://openrouter.ai/mistralai/voxtral-mini-tts-2603',
    verifiedAt: AI_MODELS_VERIFIED_AT,
  },
];

export const TTS_VOICES = {
  fr: 'fr_marie_neutral',
  en: 'en_paul_neutral',
} as const;

export type ImageCapability = {
  parameters: readonly string[];
  providerOnly: readonly string[];
  quality: 'high' | null;
  outputFormat: 'jpeg' | null;
  maxReferences: number;
};

export const IMAGE_MODEL_CAPABILITIES: Record<string, ImageCapability> = {
  [IMAGE_PRIMARY_SLUG]: {
    parameters: ['aspect_ratio', 'output_format', 'quality', 'background', 'n', 'input_references'],
    providerOnly: ['openai'],
    quality: 'high',
    outputFormat: 'jpeg',
    maxReferences: 16,
  },
  [IMAGE_FALLBACK_SLUG]: {
    parameters: ['aspect_ratio', 'background', 'n', 'input_references'],
    providerOnly: ['azure'],
    quality: null,
    outputFormat: null,
    maxReferences: 5,
  },
};

export const ASPECT_RATIOS = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16'] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

type Env = Record<string, string | undefined>;

function pinned(env: Env, key: string, fallback: string): string {
  const raw = env[key]?.trim() ?? '';
  if (raw.length === 0 || raw === 'openrouter/auto' || raw === 'openrouter/auto-beta') {
    return fallback;
  }
  return raw;
}

export function imageModelSlug(env: Env, which: 'primary' | 'fallback' = 'primary'): string {
  return pinned(
    env,
    which === 'primary' ? 'AI_IMAGE_MODEL' : 'AI_IMAGE_FALLBACK_MODEL',
    which === 'primary' ? IMAGE_PRIMARY_SLUG : IMAGE_FALLBACK_SLUG,
  );
}

export function transcribeModelSlug(env: Env, which: 'primary' | 'fallback' = 'primary'): string {
  return pinned(
    env,
    which === 'primary' ? 'AI_TRANSCRIBE_MODEL' : 'AI_TRANSCRIBE_FALLBACK_MODEL',
    which === 'primary' ? STT_PRIMARY_SLUG : STT_FALLBACK_SLUG,
  );
}

export function ttsModelSlug(env: Env, which: 'primary' | 'fallback' = 'primary'): string {
  return pinned(
    env,
    which === 'primary' ? 'AI_TTS_MODEL' : 'AI_TTS_FALLBACK_MODEL',
    which === 'primary' ? TTS_PRIMARY_SLUG : TTS_FALLBACK_SLUG,
  );
}

export function nearestAspectRatio(width: number, height: number): AspectRatio {
  const target = height === 0 ? 1 : width / height;
  let best: AspectRatio = '1:1';
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const ratio of ASPECT_RATIOS) {
    const [w, h] = ratio.split(':');
    const value = Number(w) / Number(h);
    const diff = Math.abs(value - target);
    if (diff < bestDiff) {
      best = ratio;
      bestDiff = diff;
    }
  }
  return best;
}

export function buildImageRequest(input: {
  model: string;
  prompt: string;
  referenceDataUrl?: string;
  aspectRatio: string;
  userHash: string;
}): Record<string, unknown> {
  const known = IMAGE_MODEL_CAPABILITIES[input.model];
  const body: Record<string, unknown> = {
    model: input.model,
    prompt: input.prompt,
    n: 1,
    response_format: 'b64_json',
    user: input.userHash,
  };
  const allowed = new Set(known?.parameters ?? ['aspect_ratio', 'input_references']);
  if (allowed.has('aspect_ratio')) {
    body.aspect_ratio = input.aspectRatio;
  }
  if (allowed.has('quality') && known?.quality) {
    body.quality = known.quality;
  }
  if (allowed.has('output_format') && known?.outputFormat) {
    body.output_format = known.outputFormat;
  }
  if (input.referenceDataUrl && allowed.has('input_references')) {
    body.input_references = [{ type: 'image_url', image_url: { url: input.referenceDataUrl } }];
  }
  if (known) {
    body.provider = { only: [...known.providerOnly], allow_fallbacks: false };
  }
  return body;
}

export function grossFloorCad(credits: number, worstCaseUsd: number): number {
  const net = worstCaseUsd * CREDIT_MARGIN * FX_USD_CAD * credits;
  return Math.round((net / (1 - STORE_COMMISSION)) * 100) / 100;
}

export function subprocessorNames(): string[] {
  return ['OpenAI', 'Microsoft', 'Mistral'];
}
