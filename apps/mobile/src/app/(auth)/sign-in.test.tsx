import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import {
  signInWithSocial,
  type SocialProvider,
  type SocialSignInResult,
} from '@/lib/auth/social-sign-in';
import i18n from '@/lib/i18n';

import { SignInScreen } from './_sign-in-form';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function press(label: string) {
  await act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });
}

const idleSocial = async () => ({ ok: true as const });

function renderSignIn(
  platform: string,
  signIn: (provider: SocialProvider) => Promise<SocialSignInResult> = idleSocial,
) {
  return render(
    <SignInScreen
      onCodeSent={() => undefined}
      platform={platform}
      requestCode={async () => undefined}
      signInWithSocial={signIn}
    />,
  );
}

describe('SignInScreen', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('fr');
  });

  it('asks for an email in French and keeps send disabled until the address is complete', async () => {
    await i18n.changeLanguage('fr');
    await renderSignIn('ios');
    expect(screen.getByLabelText('Courriel')).toBeTruthy();
    expect(screen.getByText('Recevoir un code')).toBeTruthy();
    expect(screen.getByLabelText('Recevoir un code').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByLabelText('Continuer avec Apple').props.accessibilityRole).toBe('button');
    expect(screen.getByLabelText('Continuer avec Google').props.accessibilityRole).toBe('button');
    expect(screen.getByLabelText('Continuer avec Facebook').props.accessibilityRole).toBe('button');
    expect(screen.getByLabelText('Continuer avec TikTok').props.accessibilityRole).toBe('button');
    expect(screen.getByTestId('auth-or-divider')).toBeTruthy();
    expect(screen.getByText('ou')).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-apple', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-google', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-facebook', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-tiktok', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('asks for an email in English and offers Apple and Google', async () => {
    await i18n.changeLanguage('en');
    await renderSignIn('ios');
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByText('Email me a code')).toBeTruthy();
    expect(screen.getByLabelText('Continue with Apple')).toBeTruthy();
    expect(screen.getByLabelText('Continue with Google')).toBeTruthy();
    expect(screen.getByLabelText('Continue with Facebook')).toBeTruthy();
    expect(screen.getByLabelText('Continue with TikTok')).toBeTruthy();
    expect(screen.getByTestId('auth-or-divider')).toBeTruthy();
    expect(screen.getByText('or')).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-apple', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-google', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-facebook', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('auth-social-icon-tiktok', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('does not show Apple on Android', async () => {
    await i18n.changeLanguage('fr');
    await renderSignIn('android');
    expect(screen.queryByLabelText('Continuer avec Apple')).toBeNull();
    expect(screen.getByLabelText('Continuer avec Google')).toBeTruthy();
    expect(screen.getByLabelText('Continuer avec Facebook')).toBeTruthy();
    expect(screen.getByLabelText('Continuer avec TikTok')).toBeTruthy();
  });

  it('shows a translated failure when the provider is missing', async () => {
    await i18n.changeLanguage('fr');
    await renderSignIn('ios', (provider) =>
      signInWithSocial({
        provider,
        platform: 'ios',
        client: null,
        config: { googleWebClientId: 'replace-google-web-client-id' },
        redirectTo: 'renoroute://auth/callback',
        openAuthSession: async () => ({ type: 'success', url: 'renoroute://auth/callback?code=x' }),
      }),
    );
    await press('Continuer avec Google');
    expect(
      await screen.findByText(
        "Cette connexion n'est pas encore disponible. Utilisez votre courriel.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Provider google is not enabled')).toBeNull();
    expect(screen.queryByText(/not configured/i)).toBeNull();
  });

  it('shows a translated signing-in label while the provider is pending', async () => {
    await i18n.changeLanguage('en');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderSignIn('ios', async () => {
      await gate;
      return { ok: false, failure: 'cancelled' };
    });
    fireEvent.press(screen.getByLabelText('Continue with Apple'));
    expect(await screen.findByText('Signing in…')).toBeTruthy();
    await act(async () => {
      release();
    });
  });

  it('shows a French offline message after a social attempt', async () => {
    await i18n.changeLanguage('fr');
    await renderSignIn('android', async () => ({ ok: false, failure: 'offline' }));
    await press('Continuer avec Google');
    expect(await screen.findByText('Connexion requise pour continuer.')).toBeTruthy();
  });

  it('does not show an error when the user cancels', async () => {
    await i18n.changeLanguage('en');
    await renderSignIn('android', async () => ({ ok: false, failure: 'cancelled' }));
    await press('Continue with Google');
    expect(screen.queryByText('Sign-in did not complete. Try again.')).toBeNull();
    expect(screen.queryByText(/not available yet/i)).toBeNull();
  });

  it('shows a French message when permission is denied', async () => {
    await i18n.changeLanguage('fr');
    await renderSignIn('android', async () => ({ ok: false, failure: 'denied' }));
    await press('Continuer avec Facebook');
    expect(
      await screen.findByText(
        "L'autorisation a été refusée. Utilisez votre courriel ou un autre compte.",
      ),
    ).toBeTruthy();
  });

  it('shows an English message when the email already exists', async () => {
    await i18n.changeLanguage('en');
    await renderSignIn('android', async () => ({ ok: false, failure: 'email_exists' }));
    await press('Continue with TikTok');
    expect(
      await screen.findByText(
        'An account already uses this email. Sign in with your email or the method you used before.',
      ),
    ).toBeTruthy();
  });

  it('reports the selected provider without an email', async () => {
    await i18n.changeLanguage('en');
    const seen: string[] = [];
    await render(
      <SignInScreen
        onAuthProviderSelected={(provider) => {
          seen.push(provider);
        }}
        onCodeSent={() => undefined}
        platform="android"
        requestCode={async () => undefined}
        signInWithSocial={idleSocial}
      />,
    );
    await press('Continue with Google');
    expect(seen).toEqual(['google']);
  });

  it('does not render a thrown English provider error', async () => {
    await i18n.changeLanguage('en');
    await renderSignIn('android', async () => {
      throw new Error('Provider google is not enabled');
    });
    await press('Continue with Google');
    expect(await screen.findByText('Sign-in did not complete. Try again.')).toBeTruthy();
    expect(screen.queryByText('Provider google is not enabled')).toBeNull();
  });

  it('keeps the password field hidden for a normal email', async () => {
    await i18n.changeLanguage('en');
    await renderSignIn('android');
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('auth-email'), 'homeowner@example.com');
    });
    expect(screen.getByTestId('auth-email').props.value).toBe('homeowner@example.com');
    expect(screen.queryByTestId('auth-password')).toBeNull();
    expect(screen.getByText('Email me a code')).toBeTruthy();
  });

  it('shows a password field and signs in for an allowlisted review email', async () => {
    await i18n.changeLanguage('en');
    const requestCode = jest.fn(async () => undefined);
    const signInWithPassword = jest.fn(async () => undefined);
    const onCodeSent = jest.fn();
    await render(
      <SignInScreen
        onCodeSent={onCodeSent}
        platform="android"
        requestCode={requestCode}
        reviewEmails={['play-review@renoroute.app']}
        signInWithPassword={signInWithPassword}
        signInWithSocial={idleSocial}
      />,
    );
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('auth-email'), 'play-review@renoroute.app');
    });
    expect(screen.getByTestId('auth-password')).toBeTruthy();
    expect(screen.getByText('Sign in')).toBeTruthy();
    expect(screen.getByLabelText('Sign in').props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('auth-password'), 'store-review-secret');
    });
    await press('Sign in');
    expect(signInWithPassword).toHaveBeenCalledWith(
      'play-review@renoroute.app',
      'store-review-secret',
    );
    expect(requestCode).not.toHaveBeenCalled();
    expect(onCodeSent).not.toHaveBeenCalled();
  });

  it('shows the French password labels for a review email', async () => {
    await i18n.changeLanguage('fr');
    await render(
      <SignInScreen
        onCodeSent={() => undefined}
        platform="android"
        requestCode={async () => undefined}
        reviewEmails={['play-review@renoroute.app']}
        signInWithPassword={async () => undefined}
        signInWithSocial={idleSocial}
      />,
    );
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('auth-email'), 'Play-Review@RenoRoute.app');
    });
    expect(screen.getByLabelText('Mot de passe')).toBeTruthy();
    expect(screen.getByText('Se connecter')).toBeTruthy();
  });
});
