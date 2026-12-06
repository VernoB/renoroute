import { useRouter } from 'expo-router';
import { Platform } from 'react-native';

import {
  authProviderSelectedProperties,
  ONBOARDING_EVENTS,
} from '@/features/onboarding/onboarding';
import { analytics } from '@/lib/analytics';
import { requestEmailCode } from '@/lib/auth/email-otp';
import { parseReviewEmails, signInWithReviewPassword } from '@/lib/auth/review-signin';
import type { SocialProvider, SocialSignInResult } from '@/lib/auth/social-sign-in';
import i18n from '@/lib/i18n';

import { SignInScreen } from './_sign-in-form';

const reviewEmails = parseReviewEmails(process.env.EXPO_PUBLIC_REVIEW_EMAILS);

async function requestSocialSignIn(provider: SocialProvider): Promise<SocialSignInResult> {
  const social = await import('@/lib/auth/social-supabase');
  return social.requestSocialSignIn(provider);
}

export default function SignInRoute() {
  const router = useRouter();
  return (
    <SignInScreen
      onAuthProviderSelected={(provider) => {
        analytics?.capture(
          ONBOARDING_EVENTS.authProvider,
          authProviderSelectedProperties(provider),
        );
      }}
      onCodeSent={(email) => {
        router.push({ pathname: '/(auth)/verify', params: { email } });
      }}
      platform={Platform.OS}
      requestCode={(email) => requestEmailCode(email, i18n.language)}
      reviewEmails={reviewEmails}
      signInWithPassword={(email, password) =>
        signInWithReviewPassword(email, password, reviewEmails)
      }
      signInWithSocial={requestSocialSignIn}
    />
  );
}
