/**
 * Store product identifiers. Same strings as the web catalog
 * (`renoroute_plan_standard`, `renoroute_plan_premium`). They are consumable
 * in App Store Connect and Google Play so one account can buy a plan more than once.
 */
export type OfferingPackage = {
  identifier: string;
  packageType: string;
  product: { identifier: string; priceString: string };
};

export type StoreActionReason =
  | 'cancelled'
  | 'pending'
  | 'alreadyOwned'
  | 'error'
  | 'not_configured'
  | 'unavailable'
  | 'signed_out';

export type SubscriptionPurchaseResult = { ok: true } | { ok: false; reason: StoreActionReason };

export type PaywallClose = 'purchased' | 'restored' | 'cancelled' | 'not_presented' | 'error';

function configuredKey(apiKey: string | undefined): string | null {
  if (!apiKey) {
    return null;
  }
  const trimmed = apiKey.trim();
  if (trimmed.length === 0 || trimmed.includes('replace_me')) {
    return null;
  }
  return trimmed;
}

/**
 * Dev builds may use the Test Store key. Release builds accept only the
 * platform public key (appl_ on iOS, goog_ on Android). A refused key
 * means the store is not configured.
 */
export function selectRevenueCatApiKey(input: {
  dev: boolean;
  platform: string;
  iosKey?: string;
  androidKey?: string;
  testKey?: string;
}): string | null {
  if (input.platform !== 'ios' && input.platform !== 'android') {
    return null;
  }
  const testKey = configuredKey(input.testKey);
  if (input.dev && testKey?.startsWith('test_')) {
    return testKey;
  }
  const platformKey = configuredKey(input.platform === 'ios' ? input.iosKey : input.androidKey);
  if (!platformKey || platformKey.startsWith('test_')) {
    return null;
  }
  if (input.platform === 'ios' && platformKey.startsWith('appl_')) {
    return platformKey;
  }
  if (input.platform === 'android' && platformKey.startsWith('goog_')) {
    return platformKey;
  }
  return null;
}

/** The store customer must be the Supabase user who is about to pay or restore. */
export function storeUserMatchesSession(appUserId: string, sessionUserId: string | null): boolean {
  return sessionUserId !== null && appUserId === sessionUserId;
}

export function shouldSyncStoreUser(
  currentAppUserId: string | null,
  nextUserId: string | null,
  anonymous: boolean,
): 'login' | 'logout' | 'skip' {
  if (nextUserId) {
    return currentAppUserId === nextUserId ? 'skip' : 'login';
  }
  return anonymous ? 'skip' : 'logout';
}

export function storePurchaseGate(input: {
  configured: boolean;
  userId: string | null;
}): 'ready' | 'signed_out' | 'not_configured' {
  if (!input.configured) {
    return 'not_configured';
  }
  if (!input.userId) {
    return 'signed_out';
  }
  return 'ready';
}

export function createSerialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<void> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

/** RevenueCat paywalls follow the app language. Canadian locales only. */
export function revenueCatUiLocale(language: string | undefined): 'fr-CA' | 'en-CA' {
  return language?.toLowerCase().startsWith('en') ? 'en-CA' : 'fr-CA';
}

export type StoreOfferings<T> = {
  all: Record<string, { availablePackages: T[] } | undefined>;
};

/**
 * RevenueCat offering lookup keys. The paywall reads these by lookup key,
 * never by the SDK's "current" pointer: current may point at the template
 * $rc_monthly / $rc_annual / $rc_lifetime offerings, which are not sold.
 */
export const PLAN_OFFERING_LOOKUP = 'default';
export const CREDITS_OFFERING_LOOKUP = 'credits';
export const IGNORED_OFFERING_LOOKUPS = ['$rc_monthly', '$rc_annual', '$rc_lifetime'] as const;

/** Read an offering by lookup key. Template subscription offerings are never returned. */
export function offeringPackages<T>(offerings: StoreOfferings<T>, lookupKey: string): T[] {
  if ((IGNORED_OFFERING_LOOKUPS as readonly string[]).includes(lookupKey)) {
    return [];
  }
  return offerings.all[lookupKey]?.availablePackages ?? [];
}
export function packageForProduct<T extends OfferingPackage>(
  packages: readonly T[],
  productId: string,
): T | null {
  return packages.find((pkg) => pkg.product.identifier === productId) ?? null;
}

export function pricesFromPackages(
  packages: readonly OfferingPackage[],
  productIds: readonly string[],
): Record<string, string> {
  const prices: Record<string, string> = {};
  for (const productId of productIds) {
    const found = packageForProduct(packages, productId);
    if (found && found.product.priceString.length > 0) {
      prices[productId] = found.product.priceString;
    }
  }
  return prices;
}

export function paywallClose(result: string): PaywallClose {
  switch (result) {
    case 'PURCHASED':
      return 'purchased';
    case 'RESTORED':
      return 'restored';
    case 'CANCELLED':
      return 'cancelled';
    case 'NOT_PRESENTED':
      return 'not_presented';
    default:
      return 'error';
  }
}

export function paywallGrantsAccess(close: PaywallClose): boolean {
  return close === 'purchased' || close === 'restored';
}

function readableErrorCode(error: object): string | null {
  if ('readableErrorCode' in error && typeof error.readableErrorCode === 'string') {
    return error.readableErrorCode;
  }
  if (
    'userInfo' in error &&
    error.userInfo &&
    typeof error.userInfo === 'object' &&
    'readableErrorCode' in error.userInfo &&
    typeof error.userInfo.readableErrorCode === 'string'
  ) {
    return error.userInfo.readableErrorCode;
  }
  return null;
}

/** Maps a RevenueCat purchases error to a UI outcome. Never logs the error payload. */
export function purchaseOutcome(
  error: unknown,
): 'cancelled' | 'pending' | 'alreadyOwned' | 'error' {
  if (!error || typeof error !== 'object') {
    return 'error';
  }
  const row = error as { code?: unknown; userCancelled?: unknown };
  if (row.userCancelled === true) {
    return 'cancelled';
  }
  const readable = readableErrorCode(error);
  if (readable === 'PURCHASE_CANCELLED_ERROR') {
    return 'cancelled';
  }
  if (readable === 'PAYMENT_PENDING_ERROR') {
    return 'pending';
  }
  if (readable === 'PRODUCT_ALREADY_PURCHASED_ERROR') {
    return 'alreadyOwned';
  }
  if (row.code === '1') {
    return 'cancelled';
  }
  if (row.code === '20') {
    return 'pending';
  }
  if (row.code === '6') {
    return 'alreadyOwned';
  }
  return 'error';
}

export function customerHasStorePurchase(info: {
  allPurchasedProductIdentifiers?: readonly string[];
  nonSubscriptionTransactions?: readonly unknown[];
  activeSubscriptions?: readonly string[];
  entitlements?: { active?: Record<string, unknown> };
}): boolean {
  if ((info.allPurchasedProductIdentifiers?.length ?? 0) > 0) {
    return true;
  }
  if ((info.nonSubscriptionTransactions?.length ?? 0) > 0) {
    return true;
  }
  if ((info.activeSubscriptions?.length ?? 0) > 0) {
    return true;
  }
  return Object.keys(info.entitlements?.active ?? {}).length > 0;
}

export type CreditProductStore = {
  getProducts: (ids: string[], type?: string) => Promise<Array<{ identifier: string }>>;
  getOfferings: () => Promise<{
    all: Record<string, { availablePackages: Array<{ product: { identifier: string } }> }>;
  }>;
};

/**
 * Prefer getProducts with NON_SUBSCRIPTION (Android consumables default to
 * SUBSCRIPTION otherwise), then fall back to offerings.all.credits.
 */
export async function resolveCreditStoreProduct(
  store: CreditProductStore,
  productCode: string,
  productCategory: { NON_SUBSCRIPTION: string },
): Promise<{ identifier: string } | null> {
  const products = await store.getProducts([productCode], productCategory.NON_SUBSCRIPTION);
  const exact = products.find((product) => product.identifier === productCode);
  if (exact) {
    return exact;
  }
  const offerings = await store.getOfferings();
  const fallback = offeringPackages(offerings, CREDITS_OFFERING_LOOKUP).find(
    (pack) => pack.product.identifier === productCode,
  );
  return fallback?.product ?? null;
}
