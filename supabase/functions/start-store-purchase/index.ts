import { isPlanProductCode } from '../../../packages/shared/src/payments/products.ts';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StartStorePurchaseResult =
  | { ok: true }
  | { ok: false; reason: 'forbidden' | 'invalid' | 'error' };

export function parseStartStorePurchase(input: {
  planId: unknown;
  productCode: unknown;
}): { planId: string; productCode: string } | null {
  if (typeof input.planId !== 'string' || !UUID.test(input.planId)) {
    return null;
  }
  if (!isPlanProductCode(input.productCode)) {
    return null;
  }
  return { planId: input.planId, productCode: input.productCode };
}

export async function startStorePurchase(input: {
  planId: unknown;
  productCode: unknown;
  userId: string;
  ownsPlan: (planId: string, userId: string) => Promise<boolean>;
  insertIntent: (row: { ownerId: string; planId: string; productCode: string }) => Promise<void>;
}): Promise<StartStorePurchaseResult> {
  const parsed = parseStartStorePurchase(input);
  if (!parsed || !UUID.test(input.userId)) {
    return { ok: false, reason: 'invalid' };
  }
  const owns = await input.ownsPlan(parsed.planId, input.userId);
  if (!owns) {
    return { ok: false, reason: 'forbidden' };
  }
  await input.insertIntent({
    ownerId: input.userId,
    planId: parsed.planId,
    productCode: parsed.productCode,
  });
  return { ok: true };
}

export function startStorePurchaseResponse(result: StartStorePurchaseResult): Response {
  if (!result.ok) {
    const status = result.reason === 'forbidden' ? 403 : result.reason === 'error' ? 500 : 400;
    return Response.json(result, { status });
  }
  return Response.json(result, { status: 200 });
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      return startStorePurchaseResponse({ ok: false, reason: 'invalid' });
    }
    return startStorePurchaseResponse(await serveStartStorePurchase(request, body));
  });
}

async function serveStartStorePurchase(
  request: Request,
  body: unknown,
): Promise<StartStorePurchaseResult> {
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const { userFromAuthHeader } = await import('../_shared/jwt-user.ts');
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const authHeader = request.headers.get('Authorization');
  const userClient = createClient(url, anon, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
  });
  const service = createClient(url, serviceKey);
  const user = await userFromAuthHeader(authHeader, async () => {
    const { data } = await userClient.auth.getUser();
    return data.user ? { id: data.user.id } : null;
  });
  if (!user) {
    return { ok: false, reason: 'forbidden' };
  }
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  try {
    return await startStorePurchase({
      planId: payload.planId,
      productCode: payload.productCode,
      userId: user.id,
      ownsPlan: async (planId, userId) => {
        const { data, error } = await userClient
          .from('plans')
          .select('id')
          .eq('id', planId)
          .eq('owner_id', userId)
          .maybeSingle();
        if (error) {
          throw error;
        }
        return Boolean(data && typeof data === 'object' && 'id' in data);
      },
      insertIntent: async (row) => {
        const { error } = await service.from('store_purchase_intents').insert({
          owner_id: row.ownerId,
          plan_id: row.planId,
          product_code: row.productCode,
        });
        if (error) {
          throw error;
        }
      },
    });
  } catch {
    return { ok: false, reason: 'error' };
  }
}
