import { buildOtpMail, verifySendEmailHook, type SendEmailPayload } from './otp-mail.ts';
import { sendSmtp, smtpConfigFromEnv, type SmtpConfig, type SmtpSocket } from './smtp.ts';

export type SendEmailDeps = {
  secret: string;
  nowMs: number;
  templates: { fr: string; en: string };
  lookupPreferredLocale: (userId: string) => Promise<string | null>;
  send: (message: { to: string; subject: string; html: string }) => Promise<void>;
};

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function handleSendEmail(body: string, headers: Headers, deps: SendEmailDeps): Promise<Response> {
  const signed = await verifySendEmailHook(body, headers, deps.secret, deps.nowMs);
  if (!signed) {
    return json(401, { error: { message: 'unauthorized' } });
  }
  let payload: SendEmailPayload;
  try {
    payload = JSON.parse(body) as SendEmailPayload;
  } catch {
    return json(400, { error: { message: 'invalid' } });
  }
  const userId = payload.user?.id ?? '';
  const preferred =
    USER_ID.test(userId) && typeof payload.user?.user_metadata?.locale !== 'string'
      ? await deps.lookupPreferredLocale(userId)
      : null;
  const mail = buildOtpMail(payload, deps.templates, preferred);
  if (!mail) {
    return json(400, { error: { message: 'invalid' } });
  }
  try {
    await deps.send({ to: mail.to, subject: mail.subject, html: mail.html });
  } catch (error) {
    const unconfigured = error instanceof Error && error.message === 'smtp_unconfigured';
    return json(unconfigured ? 503 : 502, {
      error: { message: unconfigured ? 'smtp_unconfigured' : 'send_failed' },
    });
  }
  return json(200, {});
}

function socketFromConn(
  current: () => Deno.Conn,
  startTls: () => Promise<void>,
): SmtpSocket {
  let pending = new Uint8Array(0);
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  return {
    readLine: async () => {
      while (true) {
        const text = decoder.decode(pending);
        const newline = text.indexOf('\n');
        if (newline !== -1) {
          pending = encoder.encode(text.slice(newline + 1));
          return text.slice(0, newline).replace(/\r$/, '');
        }
        const chunk = new Uint8Array(1024);
        const read = await current().read(chunk);
        if (read === null) {
          throw new Error('smtp_closed');
        }
        const next = new Uint8Array(pending.length + read);
        next.set(pending);
        next.set(chunk.subarray(0, read), pending.length);
        pending = next;
      }
    },
    write: async (data) => {
      const bytes = encoder.encode(data);
      let offset = 0;
      while (offset < bytes.length) {
        offset += await current().write(bytes.subarray(offset));
      }
    },
    close: async () => {
      current().close();
    },
    startTls,
  };
}

export async function sendWithSmtp(
  config: SmtpConfig,
  message: { to: string; subject: string; html: string },
): Promise<void> {
  if (config.port === 465) {
    const conn = await Deno.connectTls({ hostname: config.host, port: config.port });
    await sendSmtp(
      socketFromConn(
        () => conn,
        () => Promise.reject(new Error('smtp_starttls')),
      ),
      config,
      message,
    );
    return;
  }
  const tcp = await Deno.connect({ hostname: config.host, port: config.port });
  let active: Deno.Conn = tcp;
  await sendSmtp(
    socketFromConn(
      () => active,
      async () => {
        active = await Deno.startTls(tcp, { hostname: config.host });
      },
    ),
    config,
    message,
  );
}

function templatesFromDisk(): { fr: string; en: string } {
  const root = new URL('../../templates/email/', import.meta.url);
  return {
    fr: Deno.readTextFileSync(new URL('otp-fr.html', root)),
    en: Deno.readTextFileSync(new URL('otp-en.html', root)),
  };
}

async function lookupPreferredLocale(userId: string): Promise<string | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    return null;
  }
  const response = await fetch(
    `${url}/rest/v1/profiles?id=eq.${userId}&select=preferred_locale`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  if (!response.ok) {
    return null;
  }
  const rows = (await response.json()) as Array<{ preferred_locale?: string }>;
  return rows[0]?.preferred_locale ?? null;
}

if (import.meta.main) {
  const { initFunctionSentry } = await import('../_shared/sentry.ts');
  await initFunctionSentry();
  Deno.serve(async (request) => {
    if (request.method !== 'POST') {
      return json(400, { error: { message: 'invalid' } });
    }
    const config = smtpConfigFromEnv({
      SMTP_HOST: Deno.env.get('SMTP_HOST'),
      SMTP_PORT: Deno.env.get('SMTP_PORT'),
      SMTP_USER: Deno.env.get('SMTP_USER'),
      SMTP_PASS: Deno.env.get('SMTP_PASS'),
      SMTP_SENDER: Deno.env.get('SMTP_SENDER'),
      EMAIL_FROM: Deno.env.get('EMAIL_FROM'),
      RESEND_FROM: Deno.env.get('RESEND_FROM'),
    });
    return handleSendEmail(await request.text(), request.headers, {
      secret: Deno.env.get('SEND_EMAIL_HOOK_SECRET') ?? '',
      nowMs: Date.now(),
      templates: templatesFromDisk(),
      lookupPreferredLocale,
      send: async (message) => {
        if (!config) {
          throw new Error('smtp_unconfigured');
        }
        await sendWithSmtp(config, message);
      },
    });
  });
}
