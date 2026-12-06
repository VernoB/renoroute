import { BRAND } from '@renoroute/shared/config/brand';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { AuthBackdrop } from '@/lib/auth/auth-backdrop';
import { authFailure, isEmailAddress, type AuthFailure } from '@/lib/auth/email-otp-input';
import { SocialProviderIcon } from '@/lib/auth/social-provider-icon';
import { TrustMark } from '@/lib/auth/trust-mark';
import { flowContentClassName, flowContentStyle } from '@/lib/layout/screen-layout';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';
import {
  socialFailureMessageKey,
  socialProviderLabelKey,
  socialProvidersFor,
  type SocialFailure,
  type SocialProvider,
  type SocialSignInResult,
} from '@/lib/auth/social-sign-in';

export function SignInScreen({
  requestCode,
  onCodeSent,
  platform,
  signInWithSocial,
  onAuthProviderSelected,
}: {
  requestCode: (email: string) => Promise<void>;
  onCodeSent: (email: string) => void;
  platform: string;
  signInWithSocial: (provider: SocialProvider) => Promise<SocialSignInResult>;
  onAuthProviderSelected?: (provider: SocialProvider | 'email') => void;
}) {
  const { t } = useTranslation();
  const { useDesktopLayout } = useBreakpoint();
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [socialProvider, setSocialProvider] = useState<SocialProvider | null>(null);
  const [socialFailure, setSocialFailure] = useState<SocialFailure | null>(null);
  const canSend = isEmailAddress(email) && !pending;
  const socialMessage = socialFailure ? socialFailureMessageKey(socialFailure) : null;

  async function send() {
    if (!canSend) {
      return;
    }
    setPending(true);
    setFailure(null);
    onAuthProviderSelected?.('email');
    try {
      await requestCode(email.trim());
      onCodeSent(email.trim());
    } catch (error) {
      setFailure(authFailure(error));
    } finally {
      setPending(false);
    }
  }

  async function startSocial(provider: SocialProvider) {
    if (socialProvider) {
      return;
    }
    setSocialProvider(provider);
    setSocialFailure(null);
    onAuthProviderSelected?.(provider);
    try {
      const result = await signInWithSocial(provider);
      setSocialFailure(result.ok ? null : result.failure);
    } catch {
      setSocialFailure('rejected');
    } finally {
      setSocialProvider(null);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName={flowContentClassName(useDesktopLayout)}
      contentContainerStyle={flowContentStyle(useDesktopLayout)}
    >
      <AuthBackdrop />
      <Text
        accessibilityRole="header"
        className="font-display text-h1 text-neutral-900"
        testID="auth-brand"
      >
        {BRAND.name}
      </Text>
      <Text className="font-inter text-body text-neutral-700">{t('auth.valueLine')}</Text>
      <SocialSignInButtons
        onPress={(provider) => {
          void tap(() => startSocial(provider));
        }}
        pendingProvider={socialProvider}
        platform={platform}
      />
      <View
        accessibilityRole="text"
        className="flex-row items-center gap-3 py-1"
        testID="auth-or-divider"
      >
        <View className="h-px flex-1 bg-neutral-400" />
        <Text className="font-inter text-caption text-neutral-600">{t('auth.orContinue')}</Text>
        <View className="h-px flex-1 bg-neutral-400" />
      </View>
      <Text className="font-inter-semibold text-body text-neutral-900">{t('auth.emailLabel')}</Text>
      <TextInput
        accessibilityLabel={t('auth.emailLabel')}
        autoCapitalize="none"
        autoComplete="email"
        className="min-h-12 rounded-lg border border-neutral-400 bg-surface px-3 font-inter text-body text-neutral-900"
        keyboardType="email-address"
        onChangeText={setEmail}
        placeholder={t('auth.emailLabel')}
        testID="auth-email"
        value={email}
      />
      {failure ? (
        <Text className="font-inter text-body text-danger-700">
          {t(failure === 'offline' ? 'auth.offline' : 'auth.sendError')}
        </Text>
      ) : null}
      <Pressable
        accessibilityLabel={pending ? t('auth.sending') : t('auth.sendCode')}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSend, busy: pending }}
        className="min-h-14 items-center justify-center rounded-lg bg-primary-700 px-4"
        disabled={!canSend}
        onPress={() => {
          void tap(send);
        }}
      >
        <Text className="font-inter-semibold text-button text-surface">
          {pending ? t('auth.sending') : t('auth.sendCode')}
        </Text>
      </Pressable>
      {socialMessage ? (
        <Text className="font-inter text-body text-danger-700">{t(socialMessage)}</Text>
      ) : null}
      <View className="gap-3 rounded-2xl bg-primary-50 px-4 py-4" testID="auth-trust">
        <TrustLine icon="lock" label={t('auth.trustCode')} />
        <TrustLine icon="shield" label={t('auth.trustNotSold')} />
        <TrustLine icon="handshake" label={t('auth.trustNoCommission')} />
      </View>
    </ScrollView>
  );

  async function tap(action: () => void | Promise<void>) {
    void import('expo-haptics').then((haptics) => haptics.selectionAsync()).catch(() => undefined);
    await action();
  }
}

function TrustLine({ icon, label }: { icon: 'lock' | 'shield' | 'handshake'; label: string }) {
  return (
    <View accessibilityRole="text" className="flex-row items-center gap-3">
      <TrustMark name={icon} />
      <Text className="flex-1 font-inter text-body text-neutral-700">{label}</Text>
    </View>
  );
}

/** Official button chrome. Text stays in i18n so FR and EN both fit. */
const socialChrome = {
  google: { background: '#FFFFFF', border: '#747775', label: '#1F1F1F' },
  facebook: { background: '#1877F2', border: '#1877F2', label: '#FFFFFF' },
  tiktok: { background: '#000000', border: '#000000', label: '#FFFFFF' },
  apple: { background: '#000000', border: '#000000', label: '#FFFFFF' },
} as const;

function SocialSignInButtons({
  platform,
  pendingProvider,
  onPress,
}: {
  platform: string;
  pendingProvider: SocialProvider | null;
  onPress: (provider: SocialProvider) => void;
}) {
  const { t } = useTranslation();
  const busy = pendingProvider !== null;
  return (
    <>
      {socialProvidersFor(platform).map((provider) => {
        const pending = pendingProvider === provider;
        const chrome = socialChrome[provider];
        return (
          <Pressable
            accessibilityLabel={t(socialProviderLabelKey(provider))}
            accessibilityRole="button"
            accessibilityState={{ busy: pending, disabled: busy }}
            className="min-h-14 flex-row items-center justify-center gap-3 rounded-lg border px-4"
            disabled={busy}
            key={provider}
            onPress={() => onPress(provider)}
            style={{ backgroundColor: chrome.background, borderColor: chrome.border }}
            testID={`auth-social-${provider}`}
          >
            <SocialProviderIcon provider={provider} />
            <Text className="font-inter-semibold text-button" style={{ color: chrome.label }}>
              {pending ? t('auth.socialSigningIn') : t(socialProviderLabelKey(provider))}
            </Text>
          </Pressable>
        );
      })}
    </>
  );
}
