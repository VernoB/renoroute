import { redirectForPlatform } from '@renoroute/shared';
import { Platform } from 'react-native';

import { emailOtpLocale } from '@/lib/auth/email-otp-input';
import { supabase } from '@/lib/supabase';

function authRedirectTo(): string | null {
  const origin = typeof window === 'undefined' ? null : window.location.origin;
  return redirectForPlatform(Platform.OS, origin);
}

export async function requestEmailCode(email: string, locale?: string): Promise<void> {
  if (!supabase) {
    throw new Error('offline');
  }
  const emailRedirectTo = authRedirectTo();
  if (!emailRedirectTo) {
    throw new Error('rejected');
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: true,
      data: { locale: emailOtpLocale(locale) },
      emailRedirectTo,
    },
  });
  if (error) {
    throw new Error('rejected');
  }
}

export async function verifyEmailCode(email: string, code: string): Promise<void> {
  if (!supabase) {
    throw new Error('offline');
  }
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: code.trim(),
    type: 'email',
  });
  if (error) {
    throw new Error('rejected');
  }
}
