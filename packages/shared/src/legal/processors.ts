import { BRAND } from '../config/brand.ts';
import { AI_MODELS } from '../ai/models.ts';

export type Processor = {
  name: string;
  country: string;
  purpose: string;
  source: string;
  note: string;
};

const POSTHOG_HOST = 'https://us.i.posthog.com';

/** Privacy-page processors. Unconfirmed countries use the i18n key legal.countryUnconfirmed. */
export const PROCESSORS: readonly Processor[] = [
  {
    name: 'Supabase',
    country: 'CA',
    purpose: 'auth_db',
    source: 'https://supabase.com/dashboard/project/renoroute-prod',
    note: 'ca-central-1, read on 2026-12-02',
  },
  {
    name: 'Expo',
    country: 'US',
    purpose: 'app_build',
    source: 'https://expo.dev/privacy',
    note: 'app builds',
  },
  {
    name: 'Stripe',
    country: 'US',
    purpose: 'payments_web',
    source: 'https://stripe.com/legal/privacy-center',
    note: 'website checkout only',
  },
  {
    name: 'RevenueCat',
    country: 'US',
    purpose: 'payments_iap',
    source: 'https://www.revenuecat.com/dpa',
    note: 'in-app purchases',
  },
  {
    name: 'Apple',
    country: 'US',
    purpose: 'iap_store_auth',
    source: 'https://www.apple.com/legal/privacy/',
    note: 'App Store and Sign in with Apple',
  },
  {
    name: 'Google',
    country: 'US',
    purpose: 'iap_store_auth',
    source: 'https://policies.google.com/privacy',
    note: 'Play billing and OAuth',
  },
  {
    name: 'Meta',
    country: 'US',
    purpose: 'auth_facebook',
    source: 'https://www.facebook.com/privacy/policy/',
    note: 'Facebook Login',
  },
  {
    name: 'TikTok',
    country: 'unconfirmed',
    purpose: 'auth_tiktok',
    source: 'https://www.tiktok.com/legal/privacy-policy',
    note: 'country to be confirmed',
  },
  {
    name: 'Sentry',
    country: 'unconfirmed',
    purpose: 'errors',
    source: 'https://sentry.io/privacy/',
    note: 'country to be confirmed until SENTRY_DSN host is set',
  },
  {
    name: 'PostHog',
    country: POSTHOG_HOST.includes('us.i.posthog.com') ? 'US' : 'unconfirmed',
    purpose: 'analytics',
    source: 'https://posthog.com/docs/privacy',
    note: POSTHOG_HOST,
  },
  {
    name: 'OpenRouter',
    country: 'US',
    purpose: 'plan_vision_image_voice',
    source: 'https://openrouter.ai/privacy',
    note: `routes requests; models ${AI_MODELS.map((model) => model.slug).join(', ')}`,
  },
  {
    name: 'OpenAI',
    country: 'US',
    purpose: 'image_edit',
    source: 'https://openai.com/policies/privacy-policy/',
    note: 'primary image edit through OpenRouter',
  },
  {
    name: 'Microsoft',
    country: 'US',
    purpose: 'image_edit_fallback',
    source:
      'https://www.microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA',
    note: 'Azure fallback for image edit through OpenRouter',
  },
  {
    name: 'Mistral',
    country: 'EU',
    purpose: 'speech',
    source: 'https://mistral.ai/terms/#privacy-policy',
    note: 'speech-to-text and text-to-speech, ZDR/EU endpoint pinned',
  },
  {
    name: 'GitHub Pages',
    country: 'US',
    purpose: 'website',
    source:
      'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
    note: 'landing host',
  },
  {
    name: 'Bunny Fonts',
    country: 'EU',
    purpose: 'fonts',
    source: 'https://bunny.net/privacy/',
    note: 'landing only',
  },
];

export const RETENTION = {
  waitlistMonths: 24,
  paymentsYears: 6,
  account: 'until_deleted',
  photos: 'until_deleted_or_account',
} as const;

export function legalContactEmail(): string {
  return BRAND.supportEmail;
}

export const LEGAL_PATHS = {
  privacy: 'privacy.html',
  terms: 'terms.html',
  deleteAccount: 'delete-account.html',
} as const;

export function legalPageUrl(
  page: keyof typeof LEGAL_PATHS,
  baseUrl: string = BRAND.websiteUrl,
): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(LEGAL_PATHS[page], base).href;
}

export function processorCountryKey(country: string): 'legal.countryUnconfirmed' | null {
  return country === 'unconfirmed' ? 'legal.countryUnconfirmed' : null;
}
