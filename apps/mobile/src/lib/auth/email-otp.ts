import { emailOtpLocale } from '@/lib/auth/email-otp-input';
import { supabase } from '@/lib/supabase';

export async function requestEmailCode(email: string, locale?: string): Promise<void> {
  if (!supabase) {
    throw new Error('offline');
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, data: { locale: emailOtpLocale(locale) } },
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
