import { resolveLocale, type AppLocale } from '../../../packages/shared/src/i18n/locale.ts';

export type OtpMail = {
  to: string;
  locale: AppLocale;
  subject: string;
  html: string;
};

export type SendEmailUser = {
  id?: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

export type SendEmailPayload = {
  user?: SendEmailUser;
  email_data?: { token?: string };
};

const HOOK_TOLERANCE_MS = 5 * 60 * 1000;

export function fillToken(template: string, token: string): string {
  return template.split('{{ .Token }}').join(token);
}

export function renderOtpEmail(template: string, token: string): { subject: string; html: string } {
  const filled = fillToken(template, token);
  const subject = /<!--\s*subject:\s*(.+?)\s*-->/.exec(filled)?.[1]?.trim() ?? '';
  return { subject, html: filled };
}

/** App locale on the Auth user, then the saved profile, then French. */
export function chooseOtpLocale(
  metadataLocale: unknown,
  preferredLocale: unknown,
): AppLocale {
  return resolveLocale({
    saved: typeof metadataLocale === 'string' ? metadataLocale : null,
    deviceLanguage: typeof preferredLocale === 'string' ? preferredLocale : null,
    fallback: 'fr',
  });
}

export function buildOtpMail(
  payload: SendEmailPayload,
  templates: Record<AppLocale, string>,
  preferredLocale: unknown,
): OtpMail | null {
  const to = payload.user?.email?.trim() ?? '';
  const token = payload.email_data?.token?.trim() ?? '';
  if (!to.includes('@') || token.length === 0) {
    return null;
  }
  const locale = chooseOtpLocale(payload.user?.user_metadata?.locale, preferredLocale);
  const rendered = renderOtpEmail(templates[locale], token);
  if (rendered.subject.length === 0 || !rendered.html.includes(token)) {
    return null;
  }
  return { to, locale, subject: rendered.subject, html: rendered.html };
}

export function decodeHookSecret(secret: string): Uint8Array | null {
  const raw = secret.trim().replace(/^v1,whsec_/, '');
  if (raw.length === 0 || raw.includes('replace')) {
    return null;
  }
  try {
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

async function hmacSha256(secret: Uint8Array, content: string): Promise<string> {
  const copy = new Uint8Array(secret.byteLength);
  copy.set(secret);
  const key = await crypto.subtle.importKey(
    'raw',
    copy.buffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(content));
  return bytesToBase64(new Uint8Array(mac));
}

function signaturesMatch(expected: string, presented: string): boolean {
  const left = new TextEncoder().encode(expected);
  const right = new TextEncoder().encode(presented);
  if (left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return diff === 0;
}

export async function verifySendEmailHook(
  body: string,
  headers: Headers,
  secret: string,
  nowMs: number,
): Promise<boolean> {
  const key = decodeHookSecret(secret);
  const id = headers.get('webhook-id') ?? '';
  const timestamp = headers.get('webhook-timestamp') ?? '';
  const signatureHeader = headers.get('webhook-signature') ?? '';
  if (!key || !id || !timestamp || !signatureHeader) {
    return false;
  }
  const stamped = Number(timestamp);
  if (!Number.isFinite(stamped) || Math.abs(nowMs - stamped * 1000) > HOOK_TOLERANCE_MS) {
    return false;
  }
  const expected = await hmacSha256(key, `${id}.${timestamp}.${body}`);
  return signatureHeader.split(' ').some((part) => {
    const [version, value] = part.split(',');
    return version === 'v1' && value !== undefined && signaturesMatch(expected, value);
  });
}

export async function signSendEmailHook(
  body: string,
  id: string,
  timestampSeconds: number,
  secret: string,
): Promise<string> {
  const key = decodeHookSecret(secret);
  if (!key) {
    throw new Error('secret');
  }
  const mac = await hmacSha256(key, `${id}.${timestampSeconds}.${body}`);
  return `v1,${mac}`;
}
