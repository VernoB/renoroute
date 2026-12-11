import * as Sentry from '@sentry/react-native';
import type { ComponentType } from 'react';
import { useEffect, useRef } from 'react';
import { useNavigationContainerRef } from 'expo-router';

import { scrubSentryEvent } from '@renoroute/shared/observability';

import { sentryInitDefaults, sentryTraceSampleRate } from './sentry-options';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'local';
const navigationIntegration = Sentry.reactNavigationIntegration();

export const sentryEnabled = Boolean(dsn);

export { sentryTraceSampleRate };

if (dsn) {
  Sentry.init({
    dsn,
    environment: appEnv,
    ...sentryInitDefaults,
    tracesSampleRate: sentryTraceSampleRate(appEnv),
    integrations: [navigationIntegration],
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });
}

/** Registers Expo Router navigation with Sentry once the root navigation is ready. */
export function useSentryNavigationRegistration(): void {
  const ref = useNavigationContainerRef();
  const registered = useRef(false);

  useEffect(() => {
    if (!sentryEnabled || !ref || registered.current) {
      return;
    }
    navigationIntegration.registerNavigationContainer(ref);
    registered.current = true;
  }, [ref]);
}

export function wrapWithSentry<P extends Record<string, unknown>>(
  component: ComponentType<P>,
): ComponentType<P> {
  if (!sentryEnabled) {
    return component;
  }
  return Sentry.wrap(component);
}
