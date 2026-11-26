import { handleSendEmail } from './index.ts';
import { buildOtpMail, signSendEmailHook } from './otp-mail.ts';

function assertEqual<T>(actual: T, expected: T): void {
  if (actual !== expected) {
    throw new Error('not equal');
  }
}

const secret = `v1,whsec_${btoa('send-email-hook-test-secret')}`;
const templates = {
  fr: Deno.readTextFileSync(new URL('../../templates/email/otp-fr.html', import.meta.url)),
  en: Deno.readTextFileSync(new URL('../../templates/email/otp-en.html', import.meta.url)),
};

function payload(locale: string | undefined, token = '305805'): string {
  return JSON.stringify({
    user: {
      id: '8484b834-f29e-4af2-bf42-80644d154f76',
      email: 'ada@example.com',
      user_metadata: locale === undefined ? {} : { locale },
    },
    email_data: { token },
  });
}

async function headers(body: string): Promise<Headers> {
  const timestamp = 1_763_000_000;
  return new Headers({
    'webhook-id': 'msg_test',
    'webhook-timestamp': String(timestamp),
    'webhook-signature': await signSendEmailHook(body, 'msg_test', timestamp, secret),
  });
}

Deno.test('the OTP mail follows the app locale, then the profile, then French', () => {
  const french = buildOtpMail(JSON.parse(payload('fr-CA')), templates, 'en');
  const english = buildOtpMail(JSON.parse(payload(undefined)), templates, 'en');
  const fallback = buildOtpMail(JSON.parse(payload(undefined)), templates, null);
  assertEqual(french?.locale, 'fr');
  assertEqual(french?.subject.includes('305805'), true);
  assertEqual(french?.html.includes('Voici votre code'), true);
  assertEqual(english?.locale, 'en');
  assertEqual(english?.html.includes('Here is your one-time code'), true);
  assertEqual(fallback?.locale, 'fr');
});

Deno.test('send-email rejects a bad signature and sends the locale template', async () => {
  const body = payload('en');
  const sent: Array<{ subject: string; html: string }> = [];
  const refused = await handleSendEmail(
    body,
    new Headers({ 'webhook-id': 'msg_test', 'webhook-timestamp': '1', 'webhook-signature': 'v1,nope' }),
    {
      secret,
      nowMs: 1_763_000_000_000,
      templates,
      lookupPreferredLocale: () => Promise.resolve('fr'),
      send: async (message) => {
        sent.push(message);
      },
    },
  );
  assertEqual(refused.status, 401);
  assertEqual(sent.length, 0);

  const accepted = await handleSendEmail(body, await headers(body), {
    secret,
    nowMs: 1_763_000_000_000,
    templates,
    lookupPreferredLocale: () => {
      throw new Error('profile should not be read when the app locale is on the user');
    },
    send: async (message) => {
      sent.push(message);
    },
  });
  assertEqual(accepted.status, 200);
  assertEqual(sent[0]?.html.includes('Here is your one-time code'), true);
  assertEqual(sent[0]?.html.includes('305805'), true);
});

Deno.test('send-email reports SMTP as unconfigured without sending a token error', async () => {
  const body = payload(undefined);
  let lookedUp = false;
  const response = await handleSendEmail(body, await headers(body), {
    secret,
    nowMs: 1_763_000_000_000,
    templates,
    lookupPreferredLocale: () => {
      lookedUp = true;
      return Promise.resolve('en');
    },
    send: () => Promise.reject(new Error('smtp_unconfigured')),
  });
  assertEqual(lookedUp, true);
  assertEqual(response.status, 503);
  assertEqual(await response.text(), '{"error":{"message":"smtp_unconfigured"}}');
});
