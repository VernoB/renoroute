export type AuthFailure = 'offline' | 'rejected';

export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isOtpCode(value: string): boolean {
  return /^\d{6}$/.test(value.trim());
}

export function authFailure(error: unknown): AuthFailure {
  return error instanceof Error && error.message === 'offline' ? 'offline' : 'rejected';
}

/** Auth stores only `fr` or `en`. Anything else follows the profile default, French. */
export function emailOtpLocale(locale: string | null | undefined): 'fr' | 'en' {
  const primary = locale?.trim().toLowerCase().split('-')[0];
  return primary === 'en' ? 'en' : 'fr';
}
