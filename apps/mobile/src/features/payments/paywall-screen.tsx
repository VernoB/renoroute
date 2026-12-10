import {
  BRAND,
  formatCad,
  PLAN_PRODUCTS,
  type AppLocale,
  type PlanProductCode,
} from '@renoroute/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text } from 'react-native';

export type PayChannel = 'iap' | 'web';

export type PaywallScreenProps = {
  channel: PayChannel;
  selectedCode?: PlanProductCode;
  busy?: boolean;
  messageKey?: string | null;
  unlocked?: boolean;
  /** Web only: false hides the paid checkout CTA when Stripe is not configured. */
  checkoutAvailable?: boolean;
  storePrices?: Partial<Record<PlanProductCode, string>>;
  onSelect?: (code: PlanProductCode) => void;
  onPay: (code: PlanProductCode) => void;
  onRestore?: () => void;
};

export function PaywallScreen(props: PaywallScreenProps) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = i18n.language === 'en' ? 'en' : 'fr';
  const [selected, setSelected] = useState<PlanProductCode>(
    props.selectedCode ?? 'renoroute_plan_standard',
  );
  const selectedRef = useRef(selected);
  const payKey = props.channel === 'iap' ? 'payments.payIap' : 'payments.payWeb';
  const paidCheckoutAvailable = props.channel === 'iap' || props.checkoutAvailable === true;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-4 pb-8 pt-6"
      testID={`paywall-channel-${props.channel}`}
    >
      <Text accessibilityRole="header" className="font-display text-h1 text-neutral-900">
        {t('payments.title')}
      </Text>
      <Text className="font-inter text-body text-neutral-700">{t('payments.choose')}</Text>
      <Text className="font-inter text-body text-neutral-700">{t('payments.included')}</Text>
      {props.unlocked ? (
        <Text className="font-inter text-body text-neutral-900">{t('payments.success')}</Text>
      ) : null}
      {(Object.keys(PLAN_PRODUCTS) as PlanProductCode[]).map((code) => {
        const product = PLAN_PRODUCTS[code];
        const selectedCard = selected === code;
        const storePrice = props.storePrices?.[code];
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedCard }}
            className={`min-h-[44px] rounded-lg p-4 ${selectedCard ? 'bg-primary-50' : 'bg-surface'} shadow-1`}
            onPress={() => {
              selectedRef.current = code;
              setSelected(code);
              props.onSelect?.(code);
            }}
            testID={`paywall-${code}`}
          >
            <Text className="font-display-semibold text-h2 text-neutral-900">
              {t(product.titleKey)}
            </Text>
            <Text className="font-inter text-body text-neutral-900">
              {props.channel === 'web'
                ? formatCad(product.amountCents / 100, locale)
                : (storePrice ?? t('payments.storePricePending'))}
            </Text>
          </Pressable>
        );
      })}
      {props.channel === 'web' ? (
        <>
          <Text className="font-inter text-caption text-neutral-700">
            {t('payments.taxesNote')}
          </Text>
          <Text className="font-inter text-caption text-neutral-700">
            {t('payments.refundNote')}
          </Text>
        </>
      ) : (
        <Text className="font-inter text-caption text-neutral-700">
          {t('payments.storeBillingNote')}
        </Text>
      )}
      {props.messageKey ? (
        <Text className="font-inter text-body text-neutral-700">
          {t(props.messageKey, { appName: BRAND.name })}
        </Text>
      ) : null}
      {paidCheckoutAvailable ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-[44px] items-center justify-center rounded-lg bg-primary-700 px-4"
          disabled={props.busy || props.unlocked}
          onPress={() => props.onPay(selectedRef.current)}
          testID="paywall-pay"
        >
          <Text className="font-inter-semibold text-body text-white">{t(payKey)}</Text>
        </Pressable>
      ) : (
        <Text className="font-inter text-body text-neutral-700" testID="paywall-web-unavailable">
          {t('payments.webUnavailable')}
        </Text>
      )}
      {props.channel === 'iap' ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-[44px] items-center justify-center rounded-lg px-4"
          disabled={props.busy}
          onPress={props.onRestore}
          testID="paywall-restore"
        >
          <Text className="font-inter-semibold text-body text-primary-700">
            {t('payments.restore')}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
