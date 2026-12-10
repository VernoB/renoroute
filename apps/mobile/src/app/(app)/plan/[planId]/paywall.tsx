import {
  entitlementFromUnlockedAt,
  type PlanProductCode,
  webCheckoutAvailable,
} from '@renoroute/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { beginPayment } from '@/features/payments/begin-payment';
import { PaywallScreen } from '@/features/payments/paywall-screen';
import {
  loadStorePrices,
  purchasePlan,
  restorePurchases,
} from '@/features/payments/revenuecat-client';
import i18n from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export default function PaywallRoute() {
  const router = useRouter();
  const { planId: planIdParam } = useLocalSearchParams<{ planId: string }>();
  const planId = planIdParam ?? '';
  const [busy, setBusy] = useState(false);
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [storePrices, setStorePrices] = useState<Partial<Record<PlanProductCode, string>>>({});
  const channel = Platform.OS === 'web' ? 'web' : 'iap';

  useEffect(() => {
    let live = true;
    void loadUnlocked(planId).then((isUnlocked) => {
      if (live) {
        setUnlocked(isUnlocked);
      }
    });
    if (channel === 'iap') {
      void loadStorePrices().then((prices) => {
        if (live) {
          setStorePrices(prices);
        }
      });
    }
    return () => {
      live = false;
    };
  }, [channel, planId]);

  function goToSignIn(): void {
    router.push('/(auth)/sign-in');
  }

  function waitForServer(): void {
    router.push({
      pathname: '/(app)/plan/payment-result',
      params: { planId, status: 'waiting' },
    });
  }

  return (
    <PaywallScreen
      busy={busy}
      channel={channel}
      checkoutAvailable={webCheckoutAvailable({
        platform: Platform.OS,
        stripeFlag: process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_ENABLED,
      })}
      messageKey={messageKey}
      onPay={(code) => {
        if (channel === 'web') {
          setBusy(true);
          void beginPayment({
            platform: Platform.OS,
            planId,
            productCode: code,
            returnOrigin: typeof window === 'undefined' ? '' : window.location.origin,
            purchase: async () => ({ ok: false, reason: 'not_configured' }),
            locale: i18n.language === 'en' ? 'en' : 'fr',
            requestCheckout: requestWebCheckout,
            openCheckout: (url) => {
              window.location.assign(url);
            },
          }).then((result) => {
            setBusy(false);
            if (result === 'started') {
              return;
            }
            setMessageKey(messageKeyForCheckout(result));
          });
          return;
        }
        setBusy(true);
        void purchasePlan({ productCode: code, planId }).then((result) => {
          setBusy(false);
          if (result.ok) {
            waitForServer();
            return;
          }
          if (result.reason === 'signed_out') {
            goToSignIn();
            return;
          }
          setMessageKey(messageKeyForStore(result.reason));
        });
      }}
      onRestore={() => {
        setBusy(true);
        void restorePurchases().then((result) => {
          setBusy(false);
          if (!result.ok) {
            if (result.reason === 'signed_out') {
              goToSignIn();
              return;
            }
            setMessageKey(messageKeyForStore(result.reason));
            return;
          }
          setMessageKey('payments.restoreTiedToAccount');
        });
      }}
      storePrices={storePrices}
      unlocked={unlocked}
    />
  );
}

function messageKeyForStore(reason: string): string {
  if (reason === 'cancelled') {
    return 'payments.cancelled';
  }
  if (reason === 'pending') {
    return 'payments.pending';
  }
  if (reason === 'alreadyOwned') {
    return 'payments.alreadyOwned';
  }
  if (reason === 'not_configured' || reason === 'unavailable') {
    return 'payments.sandboxOnly';
  }
  return 'payments.failed';
}

function messageKeyForCheckout(result: 'cancelled' | 'not_configured' | 'error'): string {
  if (result === 'cancelled') {
    return 'payments.cancelled';
  }
  if (result === 'not_configured') {
    return 'payments.sandboxOnly';
  }
  return 'payments.failed';
}

async function loadUnlocked(planId: string): Promise<boolean> {
  if (!supabase || !planId) {
    return false;
  }
  const { data } = await supabase
    .from('plans')
    .select('unlocked_at')
    .eq('id', planId)
    .maybeSingle();
  return entitlementFromUnlockedAt(data?.unlocked_at).unlocked;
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
