import { type PlanProductCode } from '@renoroute/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { beginPayment } from '@/features/payments/begin-payment';
import { PaywallScreen } from '@/features/payments/paywall-screen';
import { purchasesClientFromEnv } from '@/features/payments/purchases-client';
import i18n from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export default function PaywallRoute() {
  const router = useRouter();
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const [busy, setBusy] = useState(false);
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const channel = Platform.OS === 'web' ? 'web' : 'iap';

  return (
    <PaywallScreen
      busy={busy}
      channel={channel}
      messageKey={messageKey}
      onPay={(code) => {
        void beginPayment({
          platform: Platform.OS,
          planId: planId ?? '',
          productCode: code,
          returnOrigin: typeof window === 'undefined' ? '' : window.location.origin,
          purchase: (productCode) =>
            purchasesClientFromEnv(process.env.EXPO_PUBLIC_REVENUECAT_API_KEY).purchase(
              productCode,
            ),
          locale: i18n.language === 'en' ? 'en' : 'fr',
          requestCheckout: requestWebCheckout,
          openCheckout: (url) => {
            window.location.assign(url);
          },
        }).then((result) => {
          setBusy(false);
          if (result === 'started') {
            if (Platform.OS !== 'web') {
              router.push({
                pathname: '/(app)/plan/payment-result',
                params: { planId: planId ?? '', status: 'waiting' },
              });
            }
            return;
          }
          setMessageKey(
            result === 'cancelled'
              ? 'payments.cancelled'
              : result === 'not_configured'
                ? 'payments.sandboxOnly'
                : 'payments.failed',
          );
        });
        setBusy(true);
      }}
    />
  );
}

async function requestWebCheckout(body: {
  planId: string;
  productCode: PlanProductCode;
  returnOrigin: string;
  locale: 'fr' | 'en';
}): Promise<{ ok?: boolean; url?: string } | null> {
  if (!supabase) {
    return null;
  }
  const { data } = await supabase.functions.invoke('create-checkout-session', { body });
  if (!data || typeof data !== 'object') {
    return null;
  }
  return data as { ok?: boolean; url?: string };
}
