import { BRAND } from '../config/brand.ts';

/** Hosted project for mobile, Expo web, and the landing waitlist. Not a secret. */
export const SUPABASE_PROJECT_REF = 'ujqqgsxpnwrqyqsosdnt';

export const HOSTED_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;

/** What Google, Facebook, and Apple send the user back to. Not the app URL. */
export const HOSTED_AUTH_CALLBACK = `${HOSTED_SUPABASE_URL}/auth/v1/callback`;

export const LOCAL_SUPABASE_AUTH_CALLBACK = 'http://127.0.0.1:54321/auth/v1/callback';

/** What the app sends as `redirectTo`. Supabase must allow this exact URL. */
export const NATIVE_AUTH_CALLBACK = `${BRAND.scheme}://auth/callback`;

/** Expo web (`expo start --web`). 8091 is the Playwright parity server. */
export const LOCAL_WEB_ORIGINS = [
  'http://127.0.0.1:8081',
  'http://localhost:8081',
  'http://127.0.0.1:8091',
  'http://localhost:8091',
] as const;

/**
 * Legacy GitHub Pages host without the custom domain.
 * Prefer `PRODUCTION_WEB_ORIGIN`. Still allowed so old redirect URLs validate during cutover.
 */
export const PAGES_WEB_ORIGIN = 'https://vernob.github.io';

/**
 * Path of the static Expo export on the custom domain (`https://renoroute.app/app/`).
 * Also used as `EXPO_WEB_BASE_URL` / `experiments.baseUrl`.
 */
export const WEB_APP_BASE_PATH = '/app';

/**
 * @deprecated Use `WEB_APP_BASE_PATH`. Kept as an alias so existing imports keep working.
 * On the legacy `PAGES_WEB_ORIGIN` host the real path is still `/renoroute/app`.
 */
export const PAGES_APP_BASE_PATH = WEB_APP_BASE_PATH;

/** Path of the Expo export when served under `https://vernob.github.io/renoroute/`. */
export const LEGACY_PAGES_APP_BASE_PATH = '/renoroute/app';

/**
 * TODO(verify): no preview host is bought. `example.com` is reserved (RFC 2606).
 * Brown replaces this string when the preview web app has a stable origin.
 */
export const PREVIEW_WEB_ORIGIN = 'https://preview.example.com';

/** Custom domain for the landing + Expo web export (GitHub Pages). Bare origin. */
export const PRODUCTION_WEB_ORIGIN = 'https://renoroute.app';

export function webOrigins(): readonly string[] {
  return [...LOCAL_WEB_ORIGINS, PAGES_WEB_ORIGIN, PREVIEW_WEB_ORIGIN, PRODUCTION_WEB_ORIGIN];
}

/** Extra path on hosts where the app is not served at `/`. Empty for localhost and preview. */
export function webAppBasePath(origin: string): string {
  const normalized = origin.trim().replace(/\/$/, '');
  if (normalized === PRODUCTION_WEB_ORIGIN) {
    return WEB_APP_BASE_PATH;
  }
  if (normalized === PAGES_WEB_ORIGIN) {
    return LEGACY_PAGES_APP_BASE_PATH;
  }
  return '';
}

export function authRedirectUrls(): readonly string[] {
  return [
    ...webOrigins().map((origin) => `${origin}${webAppBasePath(origin)}/auth/callback`),
    NATIVE_AUTH_CALLBACK,
  ];
}

export function isAllowedWebOrigin(origin: string): boolean {
  return webOrigins().includes(origin.trim().replace(/\/$/, ''));
}

/** App redirect after Google, Facebook, TikTok, or the email link. Rejects other hosts. */
export function isAllowedAuthRedirect(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === NATIVE_AUTH_CALLBACK) {
    return true;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }
  if (url.username || url.password || url.search || url.hash) {
    return false;
  }
  const origin = `${url.protocol}//${url.host}`;
  if (!isAllowedWebOrigin(origin)) {
    return false;
  }
  return url.pathname === `${webAppBasePath(origin)}/auth/callback`;
}

export function redirectForPlatform(platform: string, origin?: string | null): string | null {
  if (platform !== 'web') {
    return NATIVE_AUTH_CALLBACK;
  }
  if (!origin || !isAllowedWebOrigin(origin)) {
    return null;
  }
  const base = origin.trim().replace(/\/$/, '');
  return `${base}${webAppBasePath(base)}/auth/callback`;
}
