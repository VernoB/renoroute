import { isReviewEmail } from '@/lib/auth/review-signin-input';
import { supabase } from '@/lib/supabase';

export { isReviewEmail, parseReviewEmails } from '@/lib/auth/review-signin-input';

/**
 * Password sign-in for store-review allowlisted emails only.
 * Does not create users; the Auth user must already exist with a password.
 */
export async function signInWithReviewPassword(
  email: string,
  password: string,
  allowlist: readonly string[],
): Promise<void> {
  if (!isReviewEmail(email, allowlist)) {
    throw new Error('rejected');
  }
  if (!password) {
    throw new Error('rejected');
  }
  if (!supabase) {
    throw new Error('offline');
  }
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error('rejected');
  }
}
