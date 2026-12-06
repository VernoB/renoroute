import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ExpoConfig } from 'expo/config';

import { BRAND } from '@renoroute/shared/config/brand';

import { colors } from './src/theme/tokens.ts';

/** Public Expo project id. Single source; not a credential and not repeated in env files. */
export const EAS_PROJECT_ID = 'f37f3a15-00e6-44a8-9cdd-ae7fe87abd93';

type PublicEnv = {
  SENTRY_ORG?: string;
  SENTRY_PROJECT?: string;
  /** Set only for `expo export --platform web`. Empty during `expo start` so local web stays at `/`. */
  webBaseUrl?: string;
};

/** `/app` from `EXPO_WEB_BASE_URL`. A missing value leaves `experiments.baseUrl` unset. */
export function normalizeWebBaseUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    return undefined;
  }
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const stripped = withSlash.replace(/\/+$/, '');
  return stripped.length > 0 ? stripped : undefined;
}

function microphonePermission(): string {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'locales', 'en.json');
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as {
    ios?: { NSMicrophoneUsageDescription?: string };
    NSMicrophoneUsageDescription?: string;
  };
  return parsed.ios?.NSMicrophoneUsageDescription ?? parsed.NSMicrophoneUsageDescription ?? '';
}

export function buildExpoConfig(env: PublicEnv): ExpoConfig {
  const plugins: NonNullable<ExpoConfig['plugins']> = [
    'expo-router',
    ['expo-localization', { supportedLocales: ['fr', 'en'] }],
    [
      'expo-splash-screen',
      {
        backgroundColor: colors.background,
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: `${BRAND.name} a besoin de la caméra pour photographier votre maison. ${BRAND.name} needs the camera to photograph your home.`,
        photosPermission: `${BRAND.name} a besoin de vos photos de rénovation pour bâtir votre plan. ${BRAND.name} needs renovation photos to build your plan.`,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission: microphonePermission(),
        enableBackgroundPlayback: false,
        enableBackgroundRecording: false,
      },
    ],
    'expo-notifications',
  ];
  if (env.SENTRY_ORG && env.SENTRY_PROJECT) {
    plugins.push([
      '@sentry/react-native/expo',
      { organization: env.SENTRY_ORG, project: env.SENTRY_PROJECT },
    ]);
  }
  const baseUrl = normalizeWebBaseUrl(env.webBaseUrl);
  return {
    name: BRAND.name,
    slug: BRAND.slug,
    scheme: BRAND.scheme,
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    icon: './assets/images/icon.png',
    ios: {
      bundleIdentifier: BRAND.iosBundleId,
      supportsTablet: false,
      icon: './assets/images/icon.png',
      infoPlist: {
        CFBundleAllowMixedLocalizations: true,
        CFBundleDisplayName: BRAND.name,
        CFBundleName: BRAND.name,
      },
      locales: { fr: './locales/fr.json', en: './locales/en.json' },
    } as ExpoConfig['ios'],
    android: {
      package: BRAND.androidPackage,
      adaptiveIcon: {
        backgroundColor: colors.primary[700],
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      blockedPermissions: [
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      ],
      predictiveBackGestureEnabled: false,
    },
    web: {
      bundler: 'metro',
      output: 'static',
      favicon: './assets/images/favicon.png',
      name: BRAND.name,
      shortName: BRAND.name,
    },
    plugins,
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
      ...(baseUrl ? { baseUrl } : {}),
    },
    updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
    runtimeVersion: { policy: 'appVersion' },
    extra: { eas: { projectId: EAS_PROJECT_ID } },
  };
}

export default buildExpoConfig({
  ...(process.env.SENTRY_ORG ? { SENTRY_ORG: process.env.SENTRY_ORG } : {}),
  ...(process.env.SENTRY_PROJECT ? { SENTRY_PROJECT: process.env.SENTRY_PROJECT } : {}),
  ...(process.env.EXPO_WEB_BASE_URL ? { webBaseUrl: process.env.EXPO_WEB_BASE_URL } : {}),
});
