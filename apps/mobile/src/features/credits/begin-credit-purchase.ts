import type { CreditPackCode } from '@renoroute/shared/credits/codes';
import { pollCreditBalance } from '@renoroute/shared/credits/poll';
import { isStripeTestCheckoutUrl, mayLinkToWebCheckout } from '@renoroute/shared/payments/channel';

export type CreditPurchaseStart = 'credited' | 'pending' | 'cancelled' | 'not_configured' | 'error';

export async function beginCreditPurchase(input: {
  platform: string;
  productCode: CreditPackCode;
  returnOrigin: string;
  locale?: 'fr' | 'en';
  purchase: (
    productCode: CreditPackCode,
  ) => Promise<{ ok: true } | { ok: false; reason: 'cancelled' | 'error' | 'not_configured' }>;
  requestCheckout: (body: {
    kind: 'credits';
    productCode: CreditPackCode;
    returnOrigin: string;
    locale: 'fr' | 'en';
    platform: string;
  }) => Promise<{ ok?: boolean; url?: string } | null>;
  openCheckout: (url: string) => void;
  loadBalance: () => Promise<number | null>;
  balanceBefore?: number;
}): Promise<CreditPurchaseStart> {
  if (!mayLinkToWebCheckout(input.platform)) {
    const result = await input.purchase(input.productCode);
    if (!result.ok) {
      return result.reason === 'cancelled' || result.reason === 'not_configured'
        ? result.reason
        : 'error';
    }
    const polled = await pollCreditBalance(input.loadBalance, (input.balanceBefore ?? 0) + 1);
    return polled === 'credited' ? 'credited' : 'pending';
  }
  const data = await input.requestCheckout({
    kind: 'credits',
    productCode: input.productCode,
    returnOrigin: input.returnOrigin,
    locale: input.locale === 'en' ? 'en' : 'fr',
    platform: 'web',
  });
  if (
    !data ||
    data.ok !== true ||
    typeof data.url !== 'string' ||
    !isStripeTestCheckoutUrl(data.url)
  ) {
    return 'error';
  }
  input.openCheckout(data.url);
  return 'pending';
}
