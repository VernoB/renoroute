import { isAllowedWebOrigin, webAppBasePath } from '../auth/redirects.ts';

export type StripeKeyMode = 'missing' | 'test' | 'refused';

/** Test keys only. A live secret is refused even if it is present in the environment. */
export function stripeKeyMode(key: string | undefined): StripeKeyMode {
  const value = key?.trim() ?? '';
  if (!value || value.includes('replace')) {
    return 'missing';
  }
  if (value.startsWith('sk_test_') || value.startsWith('rk_test_')) {
    return 'test';
  }
  return 'refused';
}

/**
 * Store binaries must not open a website checkout.
 * Apple Guideline 3.1.1(a) and Google Play's billing-choice program do not
 * list the Canada storefront. See docs/05-security.md.
 */
export function mayLinkToWebCheckout(platform: string): boolean {
  return platform === 'web';
}

export function webCheckoutUrls(
  origin: string,
  planId: string,
): { successUrl: string; cancelUrl: string } | null {
  const base = origin.trim().replace(/\/$/, '');
  if (!isAllowedWebOrigin(base) || planId.length === 0) {
    return null;
  }
  const id = encodeURIComponent(planId);
  const prefix = webAppBasePath(base);
  return {
    successUrl: `${base}${prefix}/plan/payment-result?status=success&planId=${id}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}${prefix}/plan/payment-result?status=cancel&planId=${id}`,
  };
}

export function webCreditCheckoutUrls(
  origin: string,
): { successUrl: string; cancelUrl: string } | null {
  const base = origin.trim().replace(/\/$/, '');
  if (!isAllowedWebOrigin(base)) {
    return null;
  }
  const prefix = webAppBasePath(base);
  return {
    successUrl: `${base}${prefix}/credits/result?status=success&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}${prefix}/credits/result?status=cancel`,
  };
}

export function resolveCheckoutUrls(
  env: { CHECKOUT_SUCCESS_URL?: string; CHECKOUT_CANCEL_URL?: string },
  returnOrigin: unknown,
  planId: string,
): { successUrl: string; cancelUrl: string } | null {
  if (typeof returnOrigin === 'string' && returnOrigin.trim().length > 0) {
    return webCheckoutUrls(returnOrigin, planId);
  }
  if (env.CHECKOUT_SUCCESS_URL && env.CHECKOUT_CANCEL_URL) {
    return { successUrl: env.CHECKOUT_SUCCESS_URL, cancelUrl: env.CHECKOUT_CANCEL_URL };
  }
  return null;
}

/** Hosted Checkout in test mode, or the local mock host. Never a live session. */
export function isStripeTestCheckoutUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') {
    return false;
  }
  if (url.hostname === 'checkout.stripe.test') {
    return true;
  }
  if (url.hostname !== 'checkout.stripe.com') {
    return false;
  }
  return value.includes('cs_test_') && !value.includes('cs_live_');
}

/**
 * Reads a public build-time flag. `EXPO_PUBLIC_*` values are embedded in the
 * client, so this is a public capability switch, not a secret.
 */
export function webCheckoutEnabled(value: string | undefined): boolean {
  return value === '1';
}

/** True when the web app should show a paid checkout CTA. Missing Stripe config hides it. */
export function webCheckoutAvailable(env: { platform: string; stripeFlag?: string }): boolean {
  return mayLinkToWebCheckout(env.platform) && webCheckoutEnabled(env.stripeFlag);
}
