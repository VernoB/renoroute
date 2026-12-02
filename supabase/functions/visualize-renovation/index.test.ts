import { handleVisualizeRequest, visualizeRenovation, type VisualizeStore } from './index.ts';

const photoId = '11111111-1111-4111-8111-111111111111';
const ownerId = '22222222-2222-4222-8222-222222222222';
const imageDataUrl = 'data:image/jpeg;base64,aGVsbG8=';
const consentAiAt = '2026-10-22T12:00:00.000Z';

function meter(ok = true): VisualizeStore & { refunds: string[] } {
  const refunds: string[] = [];
  return {
    refunds,
    async loadPhoto(id, owner) {
      if (id !== photoId || owner !== ownerId) {
        return null;
      }
      return { id, ownerId: owner, imageDataUrl };
    },
    async recentCount() {
      return 0;
    },
    async record() {
      return undefined;
    },
    async debit() {
      return { ok };
    },
    async refund(key) {
      refunds.push(key);
    },
  };
}

const env = { AI_API_KEY: 'replace-me', CREDITS_ENABLED: 'true', AI_IMAGE_PREVIEW_ENABLED: 'true' };

function imageResponse() {
  return Promise.resolve(
    new Response(
      JSON.stringify({
        model: 'google/gemini-2.5-flash-image',
        usage: { cost: 0.04 },
        choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,after' } }] } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );
}

Deno.test('refuses visualization without a signed-in user', async () => {
  const result = await handleVisualizeRequest(
    { locale: 'fr', photoId },
    { env, consentAiAt, userId: null, store: meter() },
  );
  if (result.available || result.reason !== 'no_consent') {
    throw new Error('expected no_consent without a JWT user');
  }
});

Deno.test('refuses a client-supplied image', async () => {
  const result = await visualizeRenovation(
    { locale: 'fr', imageDataUrl, photoId },
    { env, consentAiAt, store: meter() },
    ownerId,
  );
  if (result.available || result.reason !== 'invalid_image') {
    throw new Error('expected invalid_image');
  }
});

Deno.test('debits one credit and returns an after image', async () => {
  const result = await visualizeRenovation(
    { locale: 'en', photoId, measureHint: 'windows' },
    { env, consentAiAt, store: meter(), fetchImpl: () => imageResponse() },
    ownerId,
  );
  if (!result.available || result.afterImageDataUrl !== 'data:image/png;base64,after') {
    throw new Error('expected an after image');
  }
});

Deno.test('refunds the credit when the model returns no image', async () => {
  const credits = meter();
  const result = await visualizeRenovation(
    { locale: 'fr', photoId },
    {
      env,
      consentAiAt,
      store: credits,
      fetchImpl: () =>
        Promise.resolve(
          new Response(JSON.stringify({ choices: [{ message: { content: 'no' } }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
    },
    ownerId,
  );
  if (result.available || result.reason !== 'model_unavailable' || credits.refunds.length !== 1) {
    throw new Error('expected one refund');
  }
});

Deno.test('refuses when credits are off so the path cannot run unmetered', async () => {
  const result = await visualizeRenovation(
    { locale: 'fr', photoId },
    { env: { ...env, CREDITS_ENABLED: 'false' }, consentAiAt, store: meter() },
    ownerId,
  );
  if (result.available || result.reason !== 'disabled') {
    throw new Error('expected disabled');
  }
});

Deno.test('reports insufficient credits without calling the model', async () => {
  let called = false;
  const result = await visualizeRenovation(
    { locale: 'fr', photoId },
    {
      env,
      consentAiAt,
      store: meter(false),
      fetchImpl: () => {
        called = true;
        return imageResponse();
      },
    },
    ownerId,
  );
  if (result.reason !== 'insufficient_credits' || called) {
    throw new Error('expected insufficient_credits');
  }
});
