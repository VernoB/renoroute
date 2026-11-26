export type Entitlement = {
  unlocked: boolean;
  unlockedAt: string | null;
};

/**
 * One column, both clients. Web and mobile pass `plans.unlocked_at`
 * through this function. A refund writes null and both lock again.
 */
export function entitlementFromUnlockedAt(unlockedAt: string | null | undefined): Entitlement {
  if (typeof unlockedAt !== 'string' || unlockedAt.length === 0) {
    return { unlocked: false, unlockedAt: null };
  }
  return { unlocked: true, unlockedAt };
}
