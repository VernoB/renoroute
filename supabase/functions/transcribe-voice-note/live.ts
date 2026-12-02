import { createClient } from 'npm:@supabase/supabase-js@2';

import { userFromAuthHeader } from '../_shared/jwt-user.ts';
import { transcribeVoiceNote, type TranscribeStore, type TranscribeVoiceNoteResult } from './index.ts';

const FORMATS: Record<string, string> = {
  m4a: 'm4a',
  mp4: 'm4a',
  aac: 'aac',
  mp3: 'mp3',
  mpeg: 'mp3',
  webm: 'webm',
  wav: 'wav',
  ogg: 'ogg',
};

export async function serveTranscribe(request: Request, body: unknown): Promise<TranscribeVoiceNoteResult> {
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
    return { ok: false, reason: 'no_consent' };
  }
  const { data: profile } = await userClient.from('profiles').select('consent_ai_at').eq('id', user.id).maybeSingle();
  return transcribeVoiceNote(body, {
    env: Deno.env.toObject(),
    consentAiAt: typeof profile?.consent_ai_at === 'string' ? profile.consent_ai_at : null,
    ownerId: user.id,
    store: liveStore(service, user.id),
  });
}

function liveStore(client: unknown, ownerId: string): TranscribeStore {
  const service = client as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    from: (table: string) => { insert: (row: unknown) => Promise<{ error: { message: string } | null }> };
    storage: {
      from: (bucket: string) => {
        download: (path: string) => Promise<{ data: Blob | null }>;
        remove: (paths: string[]) => Promise<{ error: { message: string } | null }>;
      };
    };
  };
  return {
    async recentCount() {
      const { data, error } = await service.rpc('recent_action_count', {
        p_actor: ownerId,
        p_action: 'transcribe-voice-note',
        p_window: '24 hours',
      });
      if (error) {
        throw error;
      }
      return typeof data === 'number' ? data : 0;
    },
    async spendTodayUsd() {
      const { data, error } = await service.rpc('ai_spend_today_usd', { p_kind: 'stt' });
      if (error) {
        throw error;
      }
      return typeof data === 'number' ? data : Number(data ?? 0);
    },
    async record(_owner, usage) {
      await service.from('audit_log').insert({
        actor_id: ownerId,
        action: 'transcribe-voice-note',
        entity: 'voice-notes',
        metadata: {
          kind: usage?.kind ?? 'stt',
          seconds: usage?.seconds ?? null,
          cost: usage?.cost ?? null,
        },
      });
    },
    async download(owner, storagePath) {
      if (!storagePath.startsWith(`${owner}/`)) {
        return null;
      }
      const file = await service.storage.from('voice-notes').download(storagePath);
      if (!file.data) {
        return null;
      }
      const bytes = new Uint8Array(await file.data.arrayBuffer());
      const ext = storagePath.split('.').pop()?.toLowerCase() ?? '';
      const format = FORMATS[ext];
      if (!format) {
        return null;
      }
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      return { base64: btoa(binary), format, byteLength: bytes.byteLength };
    },
    async remove(storagePath) {
      const removed = await service.storage.from('voice-notes').remove([storagePath]);
      return removed.error === null;
    },
  };
}
