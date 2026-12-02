import { photoObservationSchema } from '../../../packages/shared/src/ai/photo-observation.ts';
import { OPENROUTER_AUTO_MODEL } from '../../../packages/shared/src/ai/tasks.ts';

import {
  generateImage,
  generateStructured,
  generateText,
  OPENROUTER_CHAT_URL,
  OPENROUTER_IMAGE_URL,
} from './ai-client.ts';

const env = { AI_API_KEY: 'replace-me', AI_GENERATION_ENABLED: 'true' };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.test('generateStructured sends Auto Router and parses JSON', async () => {
  let url = '';
  let payload: Record<string, unknown> = {};
  const result = await generateStructured(
    photoObservationSchema,
    [{ role: 'user', content: 'describe' }],
    {
      task: 'vision_observe',
      env,
      fetchImpl: (input, init) => {
        url = input;
        payload = JSON.parse(init.body) as Record<string, unknown>;
        return Promise.resolve(
          jsonResponse({
            model: 'google/gemini-2.5-flash',
            usage: { cost: 0.01 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    schema_version: 1,
                    category_confirmed: 'window',
                    observations: [],
                    equipment: null,
                    quality: { usable: true, issue: null },
                    pii_detected: false,
                  }),
                },
              },
            ],
          }),
        );
      },
    },
  );
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.reason}`);
  }
  if (url !== OPENROUTER_CHAT_URL) {
    throw new Error('did not call OpenRouter');
  }
  if (payload.model !== OPENROUTER_AUTO_MODEL) {
    throw new Error('did not use Auto Router');
  }
  const plugin = (payload.plugins as { id?: string; cost_tier?: string }[] | undefined)?.[0];
  if (plugin?.id !== 'auto-router' || plugin.cost_tier !== 'high') {
    throw new Error('did not ask Auto Router for the best vision model');
  }
  if (result.costUsd !== 0.01) {
    throw new Error('did not record cost');
  }
});

Deno.test('generateStructured is off when the kill switch is set', async () => {
  const result = await generateStructured(photoObservationSchema, [], {
    task: 'plan_write',
    env: { ...env, AI_GENERATION_ENABLED: 'false' },
    fetchImpl: () => {
      throw new Error('network should not run');
    },
  });
  if (result.ok || result.reason !== 'disabled') {
    throw new Error('kill switch was ignored');
  }
});

Deno.test('generateImage returns unavailable when no image is in the reply', async () => {
  const result = await generateImage({
    task: 'image_preview',
    env,
    prompt: 'after',
    fetchImpl: () => Promise.resolve(jsonResponse({ data: [{}] })),
  });
  if (result.ok || result.reason !== 'model_unavailable') {
    throw new Error('missing image should be model_unavailable');
  }
});

Deno.test('generateText sends Auto Router for transcribe and returns text', async () => {
  let url = '';
  let payload: Record<string, unknown> = {};
  const result = await generateText({
    task: 'transcribe',
    env,
    messages: [{ role: 'user', content: 'voice note' }],
    fetchImpl: (input, init) => {
      url = input;
      payload = JSON.parse(init.body) as Record<string, unknown>;
      return Promise.resolve(
        jsonResponse({
          model: 'openai/gpt-4o-mini',
          usage: { cost: 0.002 },
          choices: [{ message: { content: 'furnace is old' } }],
        }),
      );
    },
  });
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.reason}`);
  }
  if (url !== OPENROUTER_CHAT_URL) {
    throw new Error('did not call OpenRouter');
  }
  if (payload.model !== 'mistralai/voxtral-small-transcribe-3-0') {
    throw new Error('did not use the pinned transcription model');
  }
  if (payload.plugins) {
    throw new Error('transcription must not use the Auto Router');
  }
  if (result.text !== 'furnace is old' || result.costUsd !== 0.002) {
    throw new Error('did not return the transcript text');
  }
});

Deno.test('generateText is off when the kill switch is set', async () => {
  const result = await generateText({
    task: 'transcribe',
    env: { ...env, AI_GENERATION_ENABLED: 'false' },
    messages: [{ role: 'user', content: 'voice note' }],
    fetchImpl: () => {
      throw new Error('network should not run');
    },
  });
  if (result.ok || result.reason !== 'disabled') {
    throw new Error('kill switch was ignored');
  }
});

Deno.test('generateImage calls the Images API with the pinned model', async () => {
  let url = '';
  const result = await generateImage({
    task: 'image_preview',
    env,
    prompt: 'after',
    referenceDataUrl: 'data:image/jpeg;base64,abc',
    fetchImpl: (input, init) => {
      url = input;
      const body = JSON.parse(init.body) as { model?: string; quality?: string; provider?: { only?: string[] } };
      if (body.model !== 'openai/gpt-image-2.5-sunburst' || body.quality !== 'high' || body.provider?.only?.[0] !== 'openai') {
        return Promise.resolve(jsonResponse({}, 500));
      }
      return Promise.resolve(jsonResponse({ data: [{ b64_json: 'abc', media_type: 'image/jpeg' }], usage: { cost: 0.045 } }));
    },
  });
  if (!result.ok || url !== OPENROUTER_IMAGE_URL || result.imageDataUrl !== 'data:image/jpeg;base64,abc') {
    throw new Error('did not extract the after image');
  }
});

Deno.test('generateImage falls back only on 5xx or timeout, not on 402/403', async () => {
  let calls = 0;
  const billing = await generateImage({
    task: 'image_preview',
    env,
    prompt: 'after',
    fetchImpl: () => {
      calls += 1;
      return Promise.resolve(jsonResponse({}, 402));
    },
  });
  if (billing.ok || billing.reason !== 'billing' || calls !== 1) {
    throw new Error('402 must not fall back');
  }
  calls = 0;
  const models: string[] = [];
  const recovered = await generateImage({
    task: 'image_preview',
    env,
    prompt: 'after',
    fetchImpl: (_url, init) => {
      calls += 1;
      const body = JSON.parse(init.body) as { model?: string };
      models.push(body.model ?? '');
      if (calls === 1) {
        return Promise.resolve(jsonResponse({}, 500));
      }
      return Promise.resolve(
        jsonResponse({ data: [{ b64_json: 'abc', media_type: 'image/jpeg' }], usage: { cost: 0.04 } }),
      );
    },
  });
  if (!recovered.ok || calls !== 2 || models[0] === models[1]) {
    throw new Error('5xx must fall back to the secondary model');
  }
});

Deno.test('generateImage estimates cost when usage.cost is missing', async () => {
  const result = await generateImage({
    task: 'image_preview',
    env,
    prompt: 'after',
    fetchImpl: () =>
      Promise.resolve(jsonResponse({ data: [{ b64_json: 'abc', media_type: 'image/jpeg' }] })),
  });
  if (!result.ok || result.costUsd !== 0.065) {
    throw new Error(`expected estimate 0.065, got ${JSON.stringify(result)}`);
  }
});
