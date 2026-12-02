import { createClient } from 'npm:@supabase/supabase-js@2';

import { userFromAuthHeader } from '../_shared/jwt-user.ts';
import { handleStudio, type StudioDeps, type StudioImageRow, type StudioResult, type StudioSessionView, type StudioStore } from './index.ts';

type Loose = {
  from: (table: string) => {
    select: (columns: string) => LooseQuery;
    insert: (row: unknown) => LooseQuery;
    update: (row: unknown) => LooseQuery;
    eq: (column: string, value: unknown) => LooseQuery;
    in: (column: string, value: unknown[]) => LooseQuery;
    gte: (column: string, value: unknown) => LooseQuery;
    maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  };
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  storage: {
    from: (bucket: string) => {
      download: (path: string) => Promise<{ data: Blob | null }>;
      upload: (path: string, body: Uint8Array, options: { contentType: string; upsert: boolean }) => Promise<{ error: { message: string } | null }>;
      createSignedUrl: (path: string, expires: number) => Promise<{ data: { signedUrl?: string } | null }>;
    };
  };
};

type LooseQuery = {
  select: (columns: string) => LooseQuery;
  eq: (column: string, value: unknown) => LooseQuery;
  in: (column: string, value: unknown[]) => LooseQuery;
  gte: (column: string, value: unknown) => LooseQuery;
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  then: PromiseLike<{ data: unknown; error: { message: string } | null }>['then'];
};

export async function serveStudio(request: Request, body: unknown): Promise<StudioResult> {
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
  const profile = user
    ? await userClient.from('profiles').select('consent_ai_at').eq('id', user.id).maybeSingle()
    : { data: null };
  return handleStudio(body, {
    userId: user?.id ?? null,
    env: Deno.env.toObject(),
    consentAiAt: typeof profile.data?.consent_ai_at === 'string' ? profile.data.consent_ai_at : null,
    store: createLiveStore(service as unknown as Loose, user?.id ?? ''),
    runInBackground: (job) => {
      const edge = (globalThis as { EdgeRuntime?: { waitUntil: (promise: Promise<unknown>) => void } }).EdgeRuntime;
      const promise = job();
      if (edge?.waitUntil) {
        edge.waitUntil(promise);
        return;
      }
      void promise;
    },
  } satisfies StudioDeps);
}

function createLiveStore(service: Loose, ownerId: string): StudioStore {
  return {
    async balance() {
      const { data } = await service.from('credit_balances').select('balance').eq('owner_id', ownerId).maybeSingle();
      return typeof data?.balance === 'number' ? data.balance : 0;
    },
    async countActions(_owner, action) {
      const { data, error } = await service.rpc('recent_action_count', {
        p_actor: ownerId,
        p_action: action,
        p_window: '24 hours',
      });
      if (error) {
        throw error;
      }
      return typeof data === 'number' ? data : 0;
    },
    async countImages() {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data } = (await service.from('studio_images').select('id').eq('owner_id', ownerId).gte('created_at', since)) as {
        data: unknown[] | null;
      };
      return data?.length ?? 0;
    },
    async pendingCount() {
      const { data } = (await service.from('studio_images').select('id').eq('owner_id', ownerId).eq('status', 'pending')) as {
        data: unknown[] | null;
      };
      return data?.length ?? 0;
    },
    async spendTodayUsd(kind) {
      const { data, error } = await service.rpc('ai_spend_today_usd', { p_kind: kind ?? null });
      if (error) {
        throw error;
      }
      return typeof data === 'number' ? data : Number(data ?? 0);
    },
    async recordAction(_owner, action, metadata) {
      await service.from('audit_log').insert({
        actor_id: ownerId,
        action,
        entity: 'studio',
        metadata: metadata ?? {},
      });
    },
    async reconcile() {
      const { data, error } = await service.rpc('reconcile_stuck_generations', { p_owner: ownerId });
      if (error) {
        throw error;
      }
      return typeof data === 'number' ? data : 0;
    },
    async loadPhotos(_owner, photoIds, homeId) {
      let query = service.from('home_photos').select('id, owner_id, storage_path, home_id').in('id', [...photoIds]).eq('owner_id', ownerId);
      if (homeId) {
        query = query.eq('home_id', homeId);
      }
      const { data } = (await query) as {
        data: Array<{ id?: string; storage_path?: string }> | null;
      };
      const rows = data ?? [];
      if (rows.length !== photoIds.length) {
        return null;
      }
      const photos = [];
      for (const row of rows) {
        if (typeof row.id !== 'string' || typeof row.storage_path !== 'string' || !row.storage_path.startsWith(`${ownerId}/`)) {
          return null;
        }
        const file = await service.storage.from('home-photos').download(row.storage_path);
        if (!file.data) {
          return null;
        }
        const bytes = new Uint8Array(await file.data.arrayBuffer());
        if (bytes.byteLength === 0 || bytes.byteLength > 1_572_864 || jpegLongEdge(bytes) > 2048) {
          return 'photo_too_large';
        }
        photos.push({ id: row.id, imageDataUrl: `data:image/jpeg;base64,${encodeBase64(bytes)}` });
      }
      return photos;
    },
    async createSession(input) {
      const { data, error } = await service
        .from('studio_sessions')
        .insert({
          owner_id: input.ownerId,
          home_id: input.homeId,
          room: input.room,
          locale: input.locale,
          brief: input.brief,
          photo_ids: input.photoIds,
          prompt_version: 'studio_render_v1',
          status: 'questions',
        })
        .select('id')
        .maybeSingle();
      if (error || !data || typeof data.id !== 'string') {
        throw error ?? new Error('studio_session_failed');
      }
      return emptySession(
        data.id,
        input.room,
        input.photoIds,
        await this.balance(input.ownerId),
        input.homeId,
        input.brief,
        input.locale,
      );
    },
    async getSession(owner, sessionId) {
      const { data } = await service.from('studio_sessions').select('*').eq('id', sessionId).eq('owner_id', owner).maybeSingle();
      if (!data) {
        return null;
      }
      const images = (await service.from('studio_images').select('*').eq('session_id', sessionId).eq('owner_id', owner)) as {
        data: Array<Record<string, unknown>> | null;
      };
      return viewFrom(data, images.data ?? [], await this.balance(owner), service);
    },
    async saveQuestions(owner, sessionId, questions) {
      await service.from('studio_sessions').update({ questions, status: 'questions' }).eq('id', sessionId).eq('owner_id', owner);
    },
    async saveAnswers(owner, sessionId, answers) {
      await service.from('studio_sessions').update({ answers, status: 'ready' }).eq('id', sessionId).eq('owner_id', owner);
    },
    async insertPending(input) {
      const { data, error } = await service
        .from('studio_images')
        .insert({
          session_id: input.sessionId,
          owner_id: input.ownerId,
          status: 'pending',
          debit_key: input.debitKey,
          kind: input.kind ?? 'studio',
          plan_id: input.planId ?? null,
        })
        .select('id, session_id, status, debit_key, storage_path, cost_usd, created_at')
        .maybeSingle();
      if (error || !data) {
        throw error ?? new Error('studio_image_failed');
      }
      return rowFrom(data);
    },
    async findByDebitKey(debitKey) {
      const { data } = await service.from('studio_images').select('*').eq('debit_key', debitKey).maybeSingle();
      return data ? rowFrom(data) : null;
    },
    async debit(owner, key, imageId, amount) {
      const { data, error } = await service.rpc('credit_debit', {
        p_owner: owner,
        p_amount: amount,
        p_key: key,
        p_ref_type: 'studio_image',
        p_ref_id: imageId,
        p_metadata: {},
      });
      if (error) {
        throw error;
      }
      const row = firstRow(data);
      const balance = typeof row?.out_balance === 'number' ? row.out_balance : typeof row?.balance === 'number' ? row.balance : 0;
      return { ok: row?.ok === true, balance };
    },
    async refund(imageId) {
      const { error } = await service.rpc('credit_refund_generation', { p_image_id: imageId });
      if (error) {
        throw error;
      }
    },
    async mark(imageId, patch) {
      const updated = await service
        .from('studio_images')
        .update({
          status: patch.status,
          storage_path: patch.storagePath,
          cost_usd: patch.costUsd,
          model: patch.model,
          finished_at: new Date().toISOString(),
        })
        .eq('id', imageId)
        .eq('status', 'pending')
        .select('id');
      const rows = (updated as { data?: unknown }).data;
      return Array.isArray(rows) && rows.length > 0;
    },
    async removeRender(path) {
      const bucket = service.storage.from('studio-renders') as {
        remove?: (paths: string[]) => Promise<{ error: { message: string } | null }>;
      };
      if (typeof bucket.remove !== 'function') {
        return;
      }
      await bucket.remove([path]);
    },
    async getRoomPlan(owner, planId) {
      const { data } = await service
        .from('room_plans')
        .select('id, owner_id')
        .eq('id', planId)
        .eq('owner_id', owner)
        .maybeSingle();
      return data ? { id: String(data.id) } : null;
    },
    async saveDirective(owner, sessionId, directive) {
      await service.from('studio_sessions').update({ render_directive: directive }).eq('id', sessionId).eq('owner_id', owner);
    },
    async readSpeech() {
      return null;
    },
    async writeSpeech(owner, sessionId, questionId, locale, audio) {
      const path = `${owner}/${sessionId}/q-${questionId}-${locale}.mp3`;
      const uploaded = await service.storage.from('studio-audio').upload(path, audio, {
        contentType: 'audio/mpeg',
        upsert: true,
      });
      if (uploaded.error) {
        return null;
      }
      const signed = await service.storage.from('studio-audio').createSignedUrl(path, 120);
      return signed.data?.signedUrl ?? null;
    },
    async upload(owner, sessionId, imageId, dataUrl) {
      const parsed = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!parsed?.[1] || !parsed[2]) {
        return null;
      }
      const bytes = decodeBase64(parsed[2]);
      if (bytes.byteLength === 0 || bytes.byteLength > 8_000_000) {
        return null;
      }
      const ext = parsed[1] === 'jpeg' ? 'jpg' : parsed[1];
      const path = `${owner}/${sessionId}/${imageId}.${ext}`;
      const uploaded = await service.storage.from('studio-renders').upload(path, bytes, {
        contentType: `image/${parsed[1] === 'jpg' ? 'jpeg' : parsed[1]}`,
        upsert: false,
      });
      return uploaded.error ? null : path;
    },
    async select(owner, sessionId, imageId) {
      const image = await service.from('studio_images').select('id, session_id').eq('id', imageId).eq('session_id', sessionId).eq('owner_id', owner).eq('status', 'succeeded').maybeSingle();
      if (!image.data) {
        return false;
      }
      const updated = await service
        .from('studio_sessions')
        .update({ selected_image_id: imageId, status: 'selected' })
        .eq('id', sessionId)
        .eq('owner_id', owner);
      return !('error' in updated && updated.error);
    },
  };
}

function firstRow(data: unknown): { ok?: boolean; balance?: number; out_balance?: number } | null {
  if (Array.isArray(data)) {
    return (data[0] as { ok?: boolean; balance?: number; out_balance?: number } | undefined) ?? null;
  }
  return data && typeof data === 'object' ? (data as { ok?: boolean; balance?: number; out_balance?: number }) : null;
}

function jpegLongEdge(bytes: Uint8Array): number {
  for (let index = 0; index < bytes.length - 8; index += 1) {
    if (bytes[index] !== 0xff) {
      continue;
    }
    const marker = bytes[index + 1] ?? 0;
    if (marker !== 0xc0 && marker !== 0xc1 && marker !== 0xc2) {
      continue;
    }
    const height = ((bytes[index + 5] ?? 0) << 8) + (bytes[index + 6] ?? 0);
    const width = ((bytes[index + 7] ?? 0) << 8) + (bytes[index + 8] ?? 0);
    return Math.max(width, height);
  }
  return 0;
}

function rowFrom(data: Record<string, unknown>): StudioImageRow {
  return {
    id: String(data.id),
    sessionId: typeof data.session_id === 'string' ? data.session_id : null,
    status: data.status as StudioImageRow['status'],
    debitKey: String(data.debit_key),
    storagePath: typeof data.storage_path === 'string' ? data.storage_path : null,
    costUsd: typeof data.cost_usd === 'number' ? data.cost_usd : null,
    createdAt: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
  };
}

function emptySession(
  id: string,
  room: string,
  photoIds: string[],
  balance: number,
  homeId = '',
  brief = '',
  locale: 'fr' | 'en' = 'fr',
): StudioSessionView {
  return {
    id,
    room,
    homeId,
    photoIds,
    questions: [],
    answers: [],
    images: [],
    balance,
    selectedImageId: null,
    brief,
    locale,
  };
}

async function viewFrom(
  data: Record<string, unknown>,
  images: Array<Record<string, unknown>>,
  balance: number,
  service: Loose,
): Promise<StudioSessionView> {
  const views = [];
  for (const image of images) {
    const path = typeof image.storage_path === 'string' ? image.storage_path : null;
    let signedUrl: string | null = null;
    if (path && image.status === 'succeeded') {
      const signed = await service.storage.from('studio-renders').createSignedUrl(path, 120);
      signedUrl = signed.data?.signedUrl ?? null;
    }
    views.push({
      id: String(image.id),
      status: image.status as StudioSessionView['images'][number]['status'],
      signedUrl,
    });
  }
  return {
    id: String(data.id),
    room: String(data.room),
    homeId: typeof data.home_id === 'string' ? data.home_id : '',
    photoIds: Array.isArray(data.photo_ids) ? data.photo_ids.filter((id) => typeof id === 'string') : [],
    questions: data.questions ?? [],
    answers: data.answers ?? [],
    images: views,
    balance,
    selectedImageId: typeof data.selected_image_id === 'string' ? data.selected_image_id : null,
    brief: typeof data.brief === 'string' ? data.brief : '',
    locale: data.locale === 'en' ? 'en' : 'fr',
  };
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
