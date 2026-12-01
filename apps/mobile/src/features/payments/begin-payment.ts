import {
  isStripeTestCheckoutUrl,
  mayLinkToWebCheckout,
  type StripeKeyMode,
} from '@renoroute/shared/payments/channel';

import type { PurchaseProductCode, PurchaseResult } from './purchases-client';

export type CheckoutStart = 'started' | 'cancelled' | 'not_configured' | 'error';

type CheckoutBody = {
  planId: string;
  productCode: PurchaseProductCode;
  returnOrigin: string;
  locale: 'fr' | 'en';
};

type CheckoutResponse = { ok?: boolean; url?: string } | null;

/**
 * iOS and Android buy through the store. Web opens Stripe Checkout only when
 * the URL is a test-mode session. A store build never receives the URL.
 */
export async function beginPayment(input: {
  platform: string;
  planId: string;
  productCode: PurchaseProductCode;
  returnOrigin: string;
  locale?: 'fr' | 'en';
  purchase: (productCode: PurchaseProductCode) => Promise<PurchaseResult>;
  requestCheckout: (body: CheckoutBody) => Promise<CheckoutResponse>;
  openCheckout: (url: string) => void;
}): Promise<CheckoutStart> {
  if (!input.planId) {
    return 'error';
  }
  if (!mayLinkToWebCheckout(input.platform)) {
    const result = await input.purchase(input.productCode);
    if (result.ok) {
      return 'started';
    }
    return result.reason === 'cancelled' || result.reason === 'not_configured'
      ? result.reason
      : 'error';
  }
  const data = await input.requestCheckout({
    planId: input.planId,
    productCode: input.productCode,
    returnOrigin: input.returnOrigin,
    locale: input.locale === 'en' ? 'en' : 'fr',
  });
  if (!data || data.ok !== true || typeof data.url !== 'string') {
    return 'error';
  }
  if (!isStripeTestCheckoutUrl(data.url)) {
    return 'error';
  }
  input.openCheckout(data.url);
  return 'started';
}

export type { StripeKeyMode };
