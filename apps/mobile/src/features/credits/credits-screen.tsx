import { CREDIT_PACK_CODES, mayLinkToWebCheckout } from '@renoroute/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

export function CreditsScreen({
  platform,
  balance,
  pending,
  prices,
  offeredCodes = CREDIT_PACK_CODES,
  webCheckoutAvailable = true,
  onBuyStore,
  onBuyWeb,
}: {
  platform: string;
  balance: number;
  pending: boolean;
  prices: Record<string, string>;
  offeredCodes?: readonly string[];
  /** Web only: false hides the Stripe checkout buttons when keys are absent. */
  webCheckoutAvailable?: boolean;
  onBuyStore: (code: (typeof CREDIT_PACK_CODES)[number]) => void;
  onBuyWeb: (code: (typeof CREDIT_PACK_CODES)[number]) => void;
}) {
  const { t } = useTranslation();
  const web = mayLinkToWebCheckout(platform);
  const paidWeb = web && webCheckoutAvailable;
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-4 pb-8 pt-6"
      testID="credits-screen"
    >
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('credits.title')}
      </Text>
      <Text className="font-inter text-body text-neutral-900">
        {t('credits.balance', { count: balance })}
      </Text>
      <Text className="font-inter text-body text-neutral-700">{t('credits.neverExpire')}</Text>
      <Text className="font-inter text-body text-neutral-700">{t('credits.tiedToAccount')}</Text>
      {balance === 0 ? (
        <Text className="font-inter text-body text-neutral-700">{t('credits.outOfCredits')}</Text>
      ) : null}
      {pending ? (
        <Text className="font-inter text-body text-neutral-700">{t('credits.pending')}</Text>
      ) : null}
      {CREDIT_PACK_CODES.filter((code) => web || offeredCodes.includes(code)).map((code) => (
        <View className="gap-2 rounded-lg bg-surface p-4" key={code}>
          <Text className="font-inter-semibold text-body text-neutral-900">
            {code === 'renoroute_credits_30' ? t('credits.pack30Title') : t('credits.pack10Title')}
          </Text>
          {!web && prices[code] ? (
            <Text className="font-inter text-body text-neutral-700">{prices[code]}</Text>
          ) : null}
          {paidWeb || !web ? (
            <Pressable
              accessibilityRole="button"
              className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
              onPress={() => (web ? onBuyWeb(code) : onBuyStore(code))}
              testID={`credits-buy-${code}`}
            >
              <Text className="font-inter-semibold text-button text-surface">
                {t('credits.buy')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {web && !paidWeb ? (
        <Text className="font-inter text-body text-neutral-700" testID="credits-web-unavailable">
          {t('credits.webUnavailable')}
        </Text>
      ) : null}
    </ScrollView>
  );
}
