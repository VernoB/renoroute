import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BRAND } from '@renoroute/shared/config/brand';

import config, { buildExpoConfig, EAS_PROJECT_ID, normalizeWebBaseUrl } from './app.config.ts';
import { colors } from './src/theme/tokens.ts';

test('Expo config reads product identifiers from BRAND', () => {
  assert.equal(config.name, BRAND.name);
  assert.equal(config.name, 'RenoRoute');
  assert.equal(config.ios?.infoPlist?.CFBundleDisplayName, 'RenoRoute');
  assert.equal(config.ios?.infoPlist?.CFBundleName, 'RenoRoute');
  assert.equal(config.web?.name, 'RenoRoute');
  assert.equal(config.web?.shortName, 'RenoRoute');
  assert.equal(config.web?.output, 'static');
  assert.equal(buildExpoConfig({}).experiments?.baseUrl, undefined);
  assert.equal(normalizeWebBaseUrl(undefined), undefined);
  assert.equal(normalizeWebBaseUrl(' /app/ '), '/app');
  assert.equal(buildExpoConfig({ webBaseUrl: 'app' }).experiments?.baseUrl, '/app');
  assert.equal(JSON.stringify(config).includes('RénoRoute'), false);
  assert.equal(config.slug, BRAND.slug);
  assert.equal(config.scheme, BRAND.scheme);
  assert.equal(config.version, '1.0.0');
  assert.equal(config.ios?.bundleIdentifier, BRAND.iosBundleId);
  assert.equal(config.android?.package, 'ca.renoroute.app');
  assert.equal(config.ios?.supportsTablet, false);
  assert.equal(config.ios?.infoPlist?.CFBundleAllowMixedLocalizations, true);
  const audio = config.plugins?.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-audio',
  );
  if (Array.isArray(audio)) {
    const options = audio[1] as {
      microphonePermission?: string;
      enableBackgroundPlayback?: boolean;
      enableBackgroundRecording?: boolean;
    };
    assert.match(options.microphonePermission ?? '', /microphone/i);
    assert.equal(options.microphonePermission?.includes('a besoin du microphone'), false);
    assert.equal(options.enableBackgroundPlayback, false);
    assert.equal(options.enableBackgroundRecording, false);
  }
  assert.deepEqual(config.android?.blockedPermissions, [
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  ]);
  assert.equal(
    config.android?.blockedPermissions?.includes('android.permission.RECORD_AUDIO'),
    false,
  );
  assert.equal(config.android?.package, BRAND.androidPackage);
  assert.equal(config.extra?.eas?.projectId, EAS_PROJECT_ID);
  assert.equal(config.android?.adaptiveIcon?.backgroundColor, colors.primary[700]);
  const picker = config.plugins?.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
  );
  assert.equal(Array.isArray(picker), true);
  if (Array.isArray(picker)) {
    const options = picker[1] as { cameraPermission?: string; photosPermission?: string };
    assert.match(options.cameraPermission ?? '', /caméra|camera/i);
    assert.match(options.photosPermission ?? '', /photos/i);
    assert.match(options.cameraPermission ?? '', new RegExp(BRAND.name));
  }
  const splash = config.plugins?.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
  );
  assert.equal(Array.isArray(splash) ? splash[1].backgroundColor : undefined, colors.background);
  assert.equal(
    buildExpoConfig({}).plugins?.some((plugin) =>
      Array.isArray(plugin) ? plugin[0] === '@sentry/react-native/expo' : false,
    ),
    false,
  );
  const withSentry = buildExpoConfig({ SENTRY_ORG: 'renoroute', SENTRY_PROJECT: 'mobile' });
  assert.equal(
    withSentry.plugins?.some((plugin) =>
      Array.isArray(plugin) ? plugin[0] === '@sentry/react-native/expo' : false,
    ),
    true,
  );
});
