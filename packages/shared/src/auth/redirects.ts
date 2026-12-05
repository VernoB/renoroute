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
 * GitHub Pages project site. `window.location.origin` is this host.
 * The app is not at the host root. See `PAGES_APP_BASE_PATH`.
 */
export const PAGES_WEB_ORIGIN = 'https://vernob.github.io';

/** Path of the static Expo export on `PAGES_WEB_ORIGIN`. Not a prefix for every repo on that host. */
export const PAGES_APP_BASE_PATH = '/renoroute/app';

/**
 * TODO(verify): no preview host is bought. `example.com` is reserved (RFC 2606).
 * Brown replaces this string when the preview web app has a stable origin.
 */
export const PREVIEW_WEB_ORIGIN = 'https://preview.example.com';

/**
 * Bare origin for a future custom-domain web app. Not `BRAND.websiteUrl` (that may
 * include a path, e.g. the GitHub Pages project site). TODO(verify) when a domain is bought.
 */
export const PRODUCTION_WEB_ORIGIN = 'https://example.com';

export function webOrigins(): readonly string[] {
  return [...LOCAL_WEB_ORIGINS, PAGES_WEB_ORIGIN, PREVIEW_WEB_ORIGIN, PRODUCTION_WEB_ORIGIN];
}

/** Extra path on hosts where the app is not served at `/`. Empty for localhost and the placeholder domains. */
export function webAppBasePath(origin: string): string {
  const normalized = origin.trim().replace(/\/$/, '');
  return normalized === PAGES_WEB_ORIGIN ? PAGES_APP_BASE_PATH : '';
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
