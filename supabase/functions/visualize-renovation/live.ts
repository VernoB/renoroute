import { createClient } from 'npm:@supabase/supabase-js@2';

import { unavailableVisualization, type VisualizationResult } from '../../../packages/shared/src/ai/visualization.ts';
import { userFromAuthHeader } from '../_shared/jwt-user.ts';
import { handleVisualizeRequest, type VisualizeStore } from './index.ts';

export async function serveVisualize(request: Request, body: unknown): Promise<VisualizationResult> {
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
    return handleVisualizeRequest(body, { env: Deno.env.toObject(), consentAiAt: null, userId: null });
  }
  const { data: profile } = await userClient.from('profiles').select('consent_ai_at').eq('id', user.id).maybeSingle();
  return handleVisualizeRequest(body, {
    env: Deno.env.toObject(),
    userId: user.id,
    consentAiAt: typeof profile?.consent_ai_at === 'string' ? profile.consent_ai_at : null,
    store: liveStore(service, user.id),
  });
}

function liveStore(client: unknown, ownerId: string): VisualizeStore {
  const service = client as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          eq: (column: string, value: string) => {
            maybeSingle: () => Promise<{ data: { id?: string; owner_id?: string; storage_path?: string } | null }>;
          };
        };
      };
      insert: (row: unknown) => Promise<unknown>;
    };
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    storage: {
      from: (bucket: string) => {
        download: (path: string) => Promise<{ data: Blob | null }>;
      };
    };
  };
  const refunds = new Map<string, string>();
  return {
    async loadPhoto(photoId) {
      const { data } = await service
        .from('home_photos')
        .select('id, owner_id, storage_path')
        .eq('id', photoId)
        .eq('owner_id', ownerId)
        .maybeSingle();
      if (!data?.id || !data.storage_path || !data.owner_id || !data.storage_path.startsWith(`${ownerId}/`)) {
        return null;
      }
      const file = await service.storage.from('home-photos').download(data.storage_path);
      if (!file.data) {
        return null;
      }
      const bytes = new Uint8Array(await file.data.arrayBuffer());
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      return { id: data.id, ownerId: data.owner_id, imageDataUrl: `data:image/jpeg;base64,${btoa(binary)}` };
    },
    async recentCount() {
      const { data } = await service.rpc('recent_action_count', {
        p_actor: ownerId,
        p_action: 'visualize-renovation',
        p_window: '24 hours',
      });
      return typeof data === 'number' ? data : 0;
    },
    async record() {
      await service.from('audit_log').insert({ actor_id: ownerId, action: 'visualize-renovation', entity: 'home_photos' });
    },
    async debit(owner, key) {
      refunds.set(key, owner);
      const { data, error } = await service.rpc('credit_debit', {
        p_owner: owner,
        p_amount: 1,
        p_key: key,
        p_ref_type: 'visualize',
        p_ref_id: key,
        p_metadata: {},
      });
      if (error) {
        return { ok: false };
      }
      const row = Array.isArray(data) ? (data[0] as { ok?: boolean } | undefined) : (data as { ok?: boolean } | null);
      return { ok: row?.ok === true };
    },
    async refund(key) {
      const owner = refunds.get(key);
      if (!owner) {
        return;
      }
      await service.rpc('credit_grant', {
        p_owner: owner,
        p_amount: 1,
        p_kind: 'generation_refund',
        p_key: `refund:${key}`,
        p_ref_type: 'visualize',
        p_ref_id: key,
        p_provider: null,
        p_provider_ref: null,
        p_product: null,
        p_amount_cents: null,
        p_currency: null,
        p_metadata: {},
      });
    },
  };
}

export { unavailableVisualization };
