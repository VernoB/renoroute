import { cleanup, fireEvent, render } from '@testing-library/react-native';

import i18n from '@/lib/i18n';

import { CreditsScreen } from './credits-screen';

const copy = {
  fr: {
    buy: 'Acheter ce forfait',
    unavailable: "Le paiement en ligne n'est pas encore disponible. Rien n'a été débité.",
    pack10: "10 images d'inspiration",
    pack30: "30 images d'inspiration",
  },
  en: {
    buy: 'Buy this pack',
    unavailable: 'Online checkout is not available yet. Nothing was charged.',
    pack10: '10 inspiration images',
    pack30: '30 inspiration images',
  },
} as const;

function renderScreen(locale: 'fr' | 'en', webAvailable: boolean) {
  return render(
    <CreditsScreen
      balance={0}
      onBuyStore={() => undefined}
      onBuyWeb={() => undefined}
      pending={false}
      platform="web"
      prices={{}}
      webCheckoutAvailable={webAvailable}
    />,
  );
}

describe('CreditsScreen', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('fr');
  });

  it.each(['fr', 'en'] as const)('shows both packs and no Stripe copy on %s', async (locale) => {
    await i18n.changeLanguage(locale);
    const view = await renderScreen(locale, true);
    expect(view.getByText(copy[locale].pack10)).toBeTruthy();
    expect(view.getByText(copy[locale].pack30)).toBeTruthy();
    expect(view.queryByText(/stripe/i)).toBeNull();
  });

  it.each(['fr', 'en'] as const)(
    'hides web checkout buttons until Stripe is configured in %s',
    async (locale) => {
      await i18n.changeLanguage(locale);
      const view = await renderScreen(locale, false);
      expect(view.queryByTestId('credits-buy-renoroute_credits_10')).toBeNull();
      expect(view.queryByTestId('credits-buy-renoroute_credits_30')).toBeNull();
      expect(view.getByTestId('credits-web-unavailable')).toHaveTextContent(
        copy[locale].unavailable,
      );
    },
  );

  it('keeps the store purchase path on native even when the web flag is off', async () => {
    await i18n.changeLanguage('en');
    const store: string[] = [];
    const view = await render(
      <CreditsScreen
        balance={2}
        onBuyStore={(code) => {
          store.push(code);
        }}
        onBuyWeb={() => undefined}
        pending={false}
        platform="ios"
        prices={{ renoroute_credits_10: '$10.00', renoroute_credits_30: '$25.00' }}
        webCheckoutAvailable={false}
      />,
    );
    expect(view.queryByTestId('credits-web-unavailable')).toBeNull();
    expect(view.queryByText(/stripe/i)).toBeNull();
    fireEvent.press(view.getByTestId('credits-buy-renoroute_credits_10'));
    expect(store).toEqual(['renoroute_credits_10']);
  });
});
