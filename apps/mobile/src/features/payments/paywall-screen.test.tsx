import { cleanup, fireEvent, render } from '@testing-library/react-native';

import { formatCad } from '@renoroute/shared';

import i18n from '@/lib/i18n';

import { PaywallScreen } from './paywall-screen';

const copy = {
  fr: {
    title: 'Débloquer le plan complet',
    plan49: 'Plan de rénovation complet',
    plan99: 'Plan de rénovation complet, avec accompagnement',
    payIap: "Acheter dans l'app",
    payWeb: 'Payer de façon sécurisée',
    storePrice: "La boutique affiche le prix au moment de l'achat.",
    storeNote: 'La boutique encaisse le paiement et traite les remboursements.',
    restore: 'Restaurer les achats',
    taxes: 'Taxes en sus. Le taux exact reste à confirmer.',
    refund: 'La politique de remboursement sera affichée avant le paiement réel.',
    webUnavailable: "Le paiement en ligne n'est pas encore disponible. Rien n'a été débité.",
    restoreAccount:
      "Les achats sont liés à votre compte RenoRoute. Connectez-vous avec le compte utilisé pour l'achat.",
  },
  en: {
    title: 'Unlock the full plan',
    plan49: 'Full renovation plan',
    plan99: 'Full renovation plan, with extra support',
    payIap: 'Buy in the app',
    payWeb: 'Pay securely',
    storePrice: 'The store shows the price at checkout.',
    storeNote: 'The store charges the payment and handles refunds.',
    restore: 'Restore purchases',
    taxes: 'Taxes extra. The exact rate is still to be confirmed.',
    refund: 'The refund policy will be shown before a live payment.',
    webUnavailable: 'Online checkout is not available yet. Nothing was charged.',
    restoreAccount:
      'Purchases are tied to your RenoRoute account. Sign in with the account you used to buy.',
  },
} as const;

describe('PaywallScreen', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('fr');
  });

  it.each(['fr', 'en'] as const)(
    'uses the website price and checkout label in %s',
    async (locale) => {
      await i18n.changeLanguage(locale);
      const view = await render(
        <PaywallScreen
          channel="web"
          checkoutAvailable
          messageKey="payments.restoreTiedToAccount"
          onPay={() => undefined}
        />,
      );
      expect(view.getByRole('button', { name: copy[locale].payWeb })).toBeTruthy();
      expect(view.getByText(copy[locale].plan49)).toBeTruthy();
      expect(view.getByText(copy[locale].plan99)).toBeTruthy();
      expect(view.getByText(formatCad(49, locale))).toBeTruthy();
      expect(view.getByText(formatCad(99, locale))).toBeTruthy();
      expect(view.getByText(copy[locale].taxes)).toBeTruthy();
      expect(view.getByText(copy[locale].refund)).toBeTruthy();
      expect(view.getByText(copy[locale].restoreAccount)).toBeTruthy();
    },
  );

  it.each(['fr', 'en'] as const)(
    'hides the paid checkout on web until Stripe is configured in %s',
    async (locale) => {
      await i18n.changeLanguage(locale);
      let paid = false;
      const view = await render(
        <PaywallScreen
          channel="web"
          checkoutAvailable={false}
          onPay={() => {
            paid = true;
          }}
        />,
      );
      expect(view.queryByTestId('paywall-pay')).toBeNull();
      expect(view.getByTestId('paywall-web-unavailable')).toHaveTextContent(
        copy[locale].webUnavailable,
      );
      expect(paid).toBe(false);
    },
  );

  it('shows store prices and no website checkout copy', async () => {
    await i18n.changeLanguage('fr');
    const paid: string[] = [];
    let restored = 0;
    const view = await render(
      <PaywallScreen
        channel="iap"
        onPay={(code) => {
          paid.push(code);
        }}
        onRestore={() => {
          restored += 1;
        }}
        storePrices={{ renoroute_plan_standard: 'store-price' }}
      />,
    );
    expect(view.getByText(copy.fr.plan49)).toBeTruthy();
    expect(view.getByText(copy.fr.plan99)).toBeTruthy();
    expect(view.getByText('store-price')).toBeTruthy();
    expect(view.getByText(copy.fr.storePrice)).toBeTruthy();
    expect(view.getByText(copy.fr.storeNote)).toBeTruthy();
    expect(view.queryByText(copy.fr.payWeb)).toBeNull();
    expect(view.queryByText(copy.en.payWeb)).toBeNull();
    expect(view.queryByText(/stripe/i)).toBeNull();
    expect(view.queryByText(copy.fr.taxes)).toBeNull();
    expect(view.queryByText(copy.fr.refund)).toBeNull();
    fireEvent.press(view.getByTestId('paywall-renoroute_plan_premium'));
    fireEvent.press(view.getByTestId('paywall-pay'));
    fireEvent.press(view.getByTestId('paywall-restore'));
    expect(paid).toEqual(['renoroute_plan_premium']);
    expect(restored).toBe(1);
    expect(view.getByRole('button', { name: copy.fr.restore })).toBeTruthy();

    await i18n.changeLanguage('en');
    expect(view.getByText(copy.en.plan49)).toBeTruthy();
    expect(view.getByRole('button', { name: copy.en.payIap })).toBeTruthy();
    expect(view.getByText(copy.en.storeNote)).toBeTruthy();
    expect(view.queryByText(copy.en.payWeb)).toBeNull();
    expect(view.queryByText(copy.fr.payWeb)).toBeNull();
    expect(view.queryByText(/stripe/i)).toBeNull();
  });
});
