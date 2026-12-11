import { sentryPrivacyOptions } from '@renoroute/shared/observability';

/** Local keeps full tracing for verification; production stays conservative. */
export function sentryTraceSampleRate(appEnv: string): number {
  return appEnv === 'local' ? 1.0 : 0.1;
}

/**
 * Privacy defaults from the shared policy: no default PII, no Session Replay.
 * `sendDefaultPii`, replay sample rates and `beforeSend` must stay applied.
 */
export const sentryInitDefaults = {
  sendDefaultPii: sentryPrivacyOptions.sendDefaultPii,
  replaysSessionSampleRate: sentryPrivacyOptions.replaysSessionSampleRate,
  replaysOnErrorSampleRate: sentryPrivacyOptions.replaysOnErrorSampleRate,
  enableLogs: false,
} as const;
