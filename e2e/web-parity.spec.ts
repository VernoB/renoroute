import { expect, test } from '@playwright/test';

import { readMailboxOtp } from './mailbox';

const supabaseUrl = process.env.PARITY_SUPABASE_URL ?? '';
const serviceKey = process.env.PARITY_SERVICE_ROLE_KEY ?? '';

test.beforeEach(() => {
  test.skip(process.env.PARITY_READY !== '1', 'local Supabase is not running');
});

test.use({
  locale: 'en-CA',
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});

test('one account signs up, finishes onboarding, and unlocks on web and a second client', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = `parity.${Date.now()}@example.com`;
  await page.goto('/sign-in');
  await page.getByTestId('auth-email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByTestId('auth-otp-0')).toBeVisible();
  const code = await readMailboxOtp(email);
  await page.getByTestId('auth-otp-0').fill(code);
  await expect(page.getByTestId('app-home')).toBeVisible({ timeout: 20_000 });

  await page.goto('/profile');
  await page.getByTestId('profile-first-name').fill('Ada');
  await page.getByTestId('profile-postal-code').fill('B3H');
  await expect(page.getByTestId('profile-coverage-badge')).toHaveText('Fully covered');
  await page.getByTestId('profile-utility').click();
  await page.getByTestId('profile-utility-nova_scotia_power').click();
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('app-home')).toBeVisible();

  const userId = await findUserId(email);
  const homeId = await findHomeId(userId);
  const planId = await insertPreviewPlan(userId, homeId);

  await page.route('**/functions/v1/create-checkout-session', async (route) => {
    const body = route.request().postDataJSON() as {
      planId?: string;
      productCode?: string;
      returnOrigin?: string;
    };
    expect(body.planId).toBe(planId);
    expect(body.productCode).toBe('renoroute_plan_standard');
    expect(body.returnOrigin).toBe('http://127.0.0.1:8091');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        url: 'https://checkout.stripe.com/c/pay/cs_test_parity',
        sessionId: 'cs_test_parity',
      }),
    });
  });
  await page.route('https://checkout.stripe.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Stripe test mode</title><p>Stripe test mode</p>',
    });
  });

  await page.goto(`/plan/${planId}/paywall`);
  await expect(page.getByTestId('paywall-channel-web')).toBeVisible();
  const accessToken = await readAccessToken(page);
  await page.getByTestId('paywall-pay').click();
  await expect(page.getByText('Stripe test mode')).toBeVisible();

  const unlockedAt = new Date().toISOString();
  await rest(`/plans?id=eq.${planId}`, {
    method: 'PATCH',
    body: JSON.stringify({ unlocked_at: unlockedAt, status: 'unlocked' }),
  });

  const anon = process.env.PARITY_ANON_KEY ?? '';
  const mobileRead = await fetch(
    `${supabaseUrl}/rest/v1/plans?id=eq.${planId}&select=unlocked_at`,
    { headers: { apikey: anon, Authorization: `Bearer ${accessToken}` } },
  );
  const mobileRows = (await mobileRead.json()) as Array<{ unlocked_at: string | null }>;
  expect(mobileRows[0]?.unlocked_at).toBeTruthy();

  await page.goto(`/plan/payment-result?planId=${planId}&status=success`);
  await expect(page.getByTestId('payment-result-success')).toBeVisible();
});

async function readAccessToken(page: import('@playwright/test').Page): Promise<string> {
  const token = await page.evaluate(() => {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index) ?? '';
      if (!key.includes('auth-token')) {
        continue;
      }
      const raw = localStorage.getItem(key);
      if (!raw) {
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as { access_token?: string };
        if (parsed.access_token) {
          return parsed.access_token;
        }
      } catch {
        return '';
      }
    }
    return '';
  });
  if (!token) {
    throw new Error('web session was not stored for the second client');
  }
  return token;
}

async function findUserId(email: string): Promise<string> {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error('could not list local users');
  }
  const body = (await response.json()) as { users?: Array<{ id: string; email?: string }> };
  const user = (body.users ?? []).find((item) => item.email?.toLowerCase() === email.toLowerCase());
  if (!user) {
    throw new Error('signed-up user was not in local auth');
  }
  return user.id;
}

async function findHomeId(userId: string): Promise<string> {
  const response = await rest(`/homes?owner_id=eq.${userId}&select=id`, { method: 'GET' });
  const rows = (await response.json()) as Array<{ id: string }>;
  const id = rows[0]?.id;
  if (!id) {
    throw new Error('onboarding did not save a home');
  }
  return id;
}

async function insertPreviewPlan(userId: string, homeId: string): Promise<string> {
  const assessment = await rest('/assessments', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      home_id: homeId,
      owner_id: userId,
      status: 'draft',
      locale: 'en',
    }),
  });
  const assessments = (await assessment.json()) as Array<{ id: string }>;
  const assessmentId = assessments[0]?.id;
  if (!assessmentId) {
    throw new Error('could not create the local assessment');
  }
  const plan = await rest('/plans', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      assessment_id: assessmentId,
      home_id: homeId,
      owner_id: userId,
      status: 'preview',
      locale: 'en',
      content: {
        schema_version: 1,
        summary: { fr: 'Apercu', en: 'Preview' },
        items: [],
        caveats: { fr: [], en: [] },
        missing_info: [],
      },
      rebate_snapshot: [],
      disclaimer_version: '2026-10-draft',
    }),
  });
  const plans = (await plan.json()) as Array<{ id: string }>;
  const planId = plans[0]?.id;
  if (!planId) {
    throw new Error('could not create the local plan');
  }
  return planId;
}

function authHeaders(): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
}

function rest(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${supabaseUrl}/rest/v1${path}`, {
    ...init,
    headers: { ...authHeaders(), ...init.headers },
  });
}
