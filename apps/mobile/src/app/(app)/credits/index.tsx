import type { CreditPackCode } from '@renoroute/shared/credits/codes';
import { webCheckoutAvailable } from '@renoroute/shared/payments/channel';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { beginCreditPurchase } from '@/features/credits/begin-credit-purchase';
import { CreditsScreen } from '@/features/credits/credits-screen';
import { purchaseCredits } from '@/features/payments/revenuecat-client';
import i18n from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export default function CreditsRoute() {
  const [balance, setBalance] = useState(0);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void readBalance().then(setBalance);
  }, []);

  return (
    <CreditsScreen
      balance={balance}
      onBuyStore={(code) => {
        void buy(code, setPending, setBalance);
      }}
      onBuyWeb={(code) => {
        void buy(code, setPending, setBalance);
      }}
      pending={pending}
      platform={Platform.OS}
      prices={{}}
      webCheckoutAvailable={webCheckoutAvailable({
        platform: Platform.OS,
        stripeFlag: process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_ENABLED,
      })}
    />
  );
}

async function buy(
  code: CreditPackCode,
  setPending: (value: boolean) => void,
  setBalance: (value: number) => void,
): Promise<void> {
  setPending(true);
  const result = await beginCreditPurchase({
    platform: Platform.OS,
    productCode: code,
    returnOrigin: typeof window === 'undefined' ? '' : window.location.origin,
    locale: i18n.language === 'en' ? 'en' : 'fr',
    purchase: async (productCode) => {
      const purchased = await purchaseCredits(productCode);
      if (purchased.ok) {
        return { ok: true };
      }
      if (purchased.reason === 'cancelled' || purchased.reason === 'not_configured') {
        return { ok: false, reason: purchased.reason };
      }
      return { ok: false, reason: 'error' };
    },
    requestCheckout: requestCreditCheckout,
    openCheckout: (url) => {
      window.location.assign(url);
    },
    loadBalance: readBalance,
  });
  const next = await readBalance();
  setBalance(next);
  setPending(result === 'pending');
}

async function readBalance(): Promise<number> {
  if (!supabase) {
    return 0;
  }
  const { data } = await supabase.from('credit_balances').select('balance').maybeSingle();
  return typeof data?.balance === 'number' ? data.balance : 0;
}

async function requestCreditCheckout(body: {
  kind: 'credits';
  productCode: CreditPackCode;
  returnOrigin: string;
  locale: 'fr' | 'en';
  platform: string;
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
