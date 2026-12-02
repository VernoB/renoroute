/** Consumable packs. Same id on the App Store, Play, and RevenueCat. Not plan products. */
export const CREDIT_PACK_CODES = ['renoroute_credits_10', 'renoroute_credits_30'] as const;

export type CreditPackCode = (typeof CREDIT_PACK_CODES)[number];

export const CREDIT_TRANSACTION_KINDS = [
  'signup_grant',
  'plan_grant',
  'plan_revoke',
  'pack_purchase',
  'pack_revoke',
  'generation_debit',
  'generation_refund',
  'admin_adjust',
] as const;

export type CreditTransactionKind = (typeof CREDIT_TRANSACTION_KINDS)[number];

export function isCreditPackCode(value: unknown): value is CreditPackCode {
  return typeof value === 'string' && (CREDIT_PACK_CODES as readonly string[]).includes(value);
}

export function isCreditTransactionKind(value: unknown): value is CreditTransactionKind {
  return (
    typeof value === 'string' && (CREDIT_TRANSACTION_KINDS as readonly string[]).includes(value)
  );
}
