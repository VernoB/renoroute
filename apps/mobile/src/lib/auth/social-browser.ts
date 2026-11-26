import { isAllowedAuthRedirect } from '@renoroute/shared';
import { Platform } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';

import { readOAuthCallback, type AuthSessionResult } from './social-sign-in';

function webBrowser() {
  return loadOptionalModule('ExpoWebBrowser', () => import('expo-web-browser'));
}

/**
 * Opens the provider page in an auth session and waits for the app redirect.
 * TODO(verify): not tested with live Meta / Google / TikTok apps.
 * Supabase and TikTok must allow the redirect URL. No client secret is used here.
 */
export async function openAuthSession(
  authUrl: string,
  redirectTo: string,
): Promise<AuthSessionResult> {
  if (Platform.OS === 'web') {
    if (!isAllowedAuthRedirect(redirectTo) || typeof window === 'undefined') {
      return { type: 'error' };
    }
    window.location.assign(authUrl);
    return new Promise(() => undefined);
  }
  const browser = await webBrowser();
  if (!browser) {
    return { type: 'error' };
  }
  const opened = await browser.openAuthSessionAsync(authUrl, redirectTo);
  if (opened.type === 'success' && opened.url) {
    const callback = readOAuthCallback(opened.url);
    if (callback.kind === 'denied') {
      return { type: 'denied' };
    }
    return { type: 'success', url: opened.url };
  }
  if (opened.type === 'cancel' || opened.type === 'dismiss') {
    return { type: 'cancel' };
  }
  return { type: 'error' };
}
