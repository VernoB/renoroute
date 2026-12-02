import { readFunctionError } from '@renoroute/shared';

import { supabase } from '@/lib/supabase';

export type StudioQuestion = {
  id: string;
  text: string;
  options?: string[];
};

export type StudioImage = {
  id: string;
  status: string;
  signedUrl: string | null;
};

export type StudioClient = {
  start: (input: {
    room: string;
    photoIds: string[];
    brief: string;
    locale: 'fr' | 'en';
    homeId: string;
  }) => Promise<
    { ok: true; sessionId: string; questions: StudioQuestion[] } | { ok: false; reason: string }
  >;
  answer: (input: {
    sessionId: string;
    answers: { questionId: string; value: string }[];
  }) => Promise<{ ok: true } | { ok: false; reason: string }>;
  generate: (input: {
    sessionId: string;
    imageCount: number;
    clientRequestId: string;
    photoId: string;
  }) => Promise<
    | { ok: true; images: StudioImage[]; balance: number; accepted?: boolean }
    | { ok: false; reason: string }
  >;
  get: (
    sessionId: string,
  ) => Promise<
    { ok: true; images: StudioImage[]; balance: number } | { ok: false; reason: string }
  >;
  select: (
    sessionId: string,
    imageId: string,
  ) => Promise<{ ok: true } | { ok: false; reason: string }>;
  speak: (
    sessionId: string,
    questionId: string,
    locale: 'fr' | 'en',
  ) => Promise<{ ok: true; speechUrl: string | null } | { ok: false; reason: string }>;
};

async function reasonFrom(
  error: { context?: unknown; message?: string } | null,
  data: unknown,
): Promise<string> {
  const fromError = await readFunctionError(error);
  if (fromError?.reason) {
    return fromError.reason;
  }
  if (data && typeof data === 'object' && 'reason' in data && typeof data.reason === 'string') {
    return data.reason;
  }
  return 'error';
}

export function createStudioClient(): StudioClient {
  return {
    async start(input) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: { action: 'start', ...input },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      const saved = (data as { session?: { id?: string; questions?: StudioQuestion[] } }).session;
      return {
        ok: true,
        sessionId: typeof saved?.id === 'string' ? saved.id : '',
        questions: saved?.questions ?? [],
      };
    },
    async answer(input) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: { action: 'answer', ...input },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      return { ok: true };
    },
    async generate(input) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: {
          action: 'generate',
          sessionId: input.sessionId,
          imageCount: input.imageCount,
          clientRequestId: input.clientRequestId,
          photoId: input.photoId,
        },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      const body = data as {
        accepted?: boolean;
        images?: StudioImage[];
        session?: { images?: StudioImage[]; balance?: number };
      };
      return {
        ok: true,
        accepted: body.accepted === true,
        images: body.images ?? body.session?.images ?? [],
        balance: body.session?.balance ?? 0,
      };
    },
    async get(sessionId) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: { action: 'get', sessionId },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      const saved = (data as { session?: { images?: StudioImage[]; balance?: number } }).session;
      return {
        ok: true,
        images: saved?.images ?? [],
        balance: saved?.balance ?? 0,
      };
    },
    async select(sessionId, imageId) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: { action: 'select', sessionId, imageId },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      return { ok: true };
    },
    async speak(sessionId, questionId, locale) {
      if (!supabase) {
        return { ok: false, reason: 'error' };
      }
      const { data, error } = await supabase.functions.invoke('studio', {
        body: { action: 'speak', sessionId, questionId, locale },
      });
      if (error || !data || typeof data !== 'object' || (data as { ok?: boolean }).ok !== true) {
        return { ok: false, reason: await reasonFrom(error, data) };
      }
      return {
        ok: true,
        speechUrl:
          typeof (data as { speechUrl?: unknown }).speechUrl === 'string'
            ? (data as { speechUrl: string }).speechUrl
            : null,
      };
    },
  };
}

export { pollStudioUntilDone } from './poll-studio';
