import {
  parseVisualizationInput,
  shouldAttemptVisualization,
  unavailableVisualization,
  visualizationPrompt,
  type VisualizationResult,
} from '../../../packages/shared/src/ai/visualization.ts';
import { jpegBytesFromDataUrl, jpegHasGps } from '../../../packages/shared/src/photos/jpeg-exif.ts';
import { isAiGenerationEnabled } from '../../../packages/shared/src/ai/tasks.ts';
import { generateImage, type FetchLike } from '../_shared/ai-client.ts';
import { VISUALIZE_PROMPT_VERSION, VISUALIZE_SYSTEM_PROMPT } from '../_shared/prompts/visualize_v1.ts';

export type VisualizePhoto = { id: string; ownerId: string; imageDataUrl: string };

export type VisualizeStore = {
  loadPhoto: (photoId: string, ownerId: string) => Promise<VisualizePhoto | null>;
  recentCount: (ownerId: string) => Promise<number>;
  record: (ownerId: string) => Promise<void>;
  debit: (ownerId: string, key: string) => Promise<{ ok: boolean }>;
  refund: (key: string) => Promise<void>;
};

export type VisualizeDeps = {
  env: Record<string, string | undefined>;
  consentAiAt: string | null;
  fetchImpl?: FetchLike;
  store?: VisualizeStore;
};

function creditsOn(env: Record<string, string | undefined>): boolean {
  const raw = env.CREDITS_ENABLED;
  return raw !== undefined && raw.trim() !== '' && raw.trim() !== '0' && raw.trim().toLowerCase() !== 'false';
}

export function visualizeRenovationHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export async function handleVisualizeRequest(
  body: unknown,
  deps: VisualizeDeps & { userId: string | null },
): Promise<VisualizationResult> {
  if (!deps.userId) {
    return unavailableVisualization('no_consent');
  }
  return visualizeRenovation(body, deps, deps.userId);
}

export async function visualizeRenovation(
  body: unknown,
  deps: VisualizeDeps,
  ownerId: string | null = null,
): Promise<VisualizationResult> {
  if (!shouldAttemptVisualization({ env: deps.env, consentAiAt: deps.consentAiAt }) || !creditsOn(deps.env)) {
    return unavailableVisualization(deps.consentAiAt && isAiGenerationEnabled(deps.env) ? 'disabled' : deps.consentAiAt ? 'disabled' : 'no_consent');
  }
  if (body && typeof body === 'object' && 'imageDataUrl' in body) {
    return unavailableVisualization('invalid_image');
  }
  const parsed = parseVisualizationInput(body);
  if (!parsed.ok || !ownerId || !deps.store) {
    return unavailableVisualization('invalid_image');
  }
  const recent = await deps.store.recentCount(ownerId);
  if (recent >= 30) {
    return { ...unavailableVisualization('error'), reason: 'rate_limited' };
  }
  const photo = await deps.store.loadPhoto(parsed.value.photoId, ownerId);
  if (!photo || photo.ownerId !== ownerId) {
    return unavailableVisualization('invalid_image');
  }
  const jpeg = jpegBytesFromDataUrl(photo.imageDataUrl);
  if (jpeg !== null && jpegHasGps(jpeg)) {
    return unavailableVisualization('invalid_image');
  }
  const debitKey = `visualize:${ownerId}:${parsed.value.photoId}:${Date.now()}`;
  const debited = await deps.store.debit(ownerId, debitKey);
  if (!debited.ok) {
    return { ...unavailableVisualization('error'), reason: 'insufficient_credits' };
  }
  await deps.store.record(ownerId);
  const image = await generateImage({
    task: 'image_preview',
    env: deps.env,
    fetchImpl: deps.fetchImpl,
    messages: [
      { role: 'system', content: VISUALIZE_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'text', text: `${visualizationPrompt(parsed.value)} [${VISUALIZE_PROMPT_VERSION}]` },
          { type: 'image_url', image_url: { url: photo.imageDataUrl } },
        ],
      },
    ],
  });
  if (!image.ok) {
    await deps.store.refund(debitKey);
    return unavailableVisualization(image.reason === 'model_unavailable' || image.reason === 'disabled' ? image.reason : 'error');
  }
  return {
    schema_version: 1,
    available: true,
    afterImageDataUrl: image.imageDataUrl,
    model: image.model,
    costUsd: image.costUsd,
    reason: 'ok',
  };
}

export function visualizeRenovationResponse(result: VisualizationResult): Response {
  return Response.json(result, { headers: visualizeRenovationHeaders() });
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      return visualizeRenovationResponse(unavailableVisualization('invalid_image'));
    }
    const { serveVisualize } = await import('./live.ts');
    return visualizeRenovationResponse(await serveVisualize(request, body));
  });
}
