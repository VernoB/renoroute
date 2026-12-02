import { PLAN_PRODUCT_CODES, type CreditPackCode, type PlanProductCode } from '@renoroute/shared';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import {
  createSerialQueue,
  customerHasStorePurchase,
  packageForProduct,
  pricesFromPackages,
  purchaseOutcome,
  revenueCatUiLocale,
  selectRevenueCatApiKey,
  shouldSyncStoreUser,
  storePurchaseGate,
  storeUserMatchesSession,
  type OfferingPackage,
  type StoreActionReason,
  type SubscriptionPurchaseResult,
} from './revenuecat-catalog';

type PurchasesModule = typeof import('react-native-purchases');
type PurchasesUiModule = typeof import('react-native-purchases-ui');

export type RestoreResult = { ok: true; found: boolean } | { ok: false; reason: StoreActionReason };

let purchasesModule: PurchasesModule | null | undefined;
let uiModule: PurchasesUiModule | null | undefined;
let configurePromise: Promise<boolean> | null = null;
let configured = false;
let signedInUserId: string | null = null;
let uiLanguage = 'fr';

const enqueue = createSerialQueue();
let identified: Promise<void> = Promise.resolve();

async function loadPurchases(): Promise<PurchasesModule | null> {
  if (purchasesModule !== undefined) {
    return purchasesModule;
  }
  try {
    purchasesModule = await import('react-native-purchases');
    return purchasesModule;
  } catch {
    purchasesModule = null;
    return null;
  }
}

async function loadUi(): Promise<PurchasesUiModule | null> {
  if (uiModule !== undefined) {
    return uiModule;
  }
  try {
    uiModule = await import('react-native-purchases-ui');
    return uiModule;
  } catch {
    uiModule = null;
    return null;
  }
}

function apiKeyForThisBuild(): string | null {
  return selectRevenueCatApiKey({
    dev: __DEV__,
    platform: Platform.OS,
    iosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
    androidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
    testKey: process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY,
  });
}

/** Resolves after the latest configure or identity change has finished. */
export function whenStoreIdentified(): Promise<void> {
  return identified;
}

/**
 * Configures Purchases once. Pass the Supabase user id when a session
 * already exists; otherwise the store customer stays anonymous.
 */
export function configureRevenueCat(input: {
  locale: string;
  appUserId: string | null;
}): Promise<boolean> {
  uiLanguage = input.locale;
  if (configurePromise) {
    return configurePromise;
  }
  const task = enqueue(() => configureOnce(input.locale, input.appUserId));
  configurePromise = task;
  identified = task.then(() => undefined);
  return task;
}

async function configureOnce(locale: string, appUserId: string | null): Promise<boolean> {
  const apiKey = apiKeyForThisBuild();
  if (!apiKey) {
    configured = false;
    signedInUserId = null;
    return false;
  }
  const loaded = await loadPurchases();
  if (!loaded) {
    configured = false;
    return false;
  }
  const Purchases = loaded.default;
  const uiLocale = revenueCatUiLocale(locale);
  try {
    const already = await Purchases.isConfigured();
    if (!already) {
      Purchases.configure({
        apiKey,
        appUserID: appUserId,
        preferredUILocaleOverride: uiLocale,
        automaticDeviceIdentifierCollectionEnabled: false,
        diagnosticsEnabled: false,
      });
    }
    if (__DEV__) {
      await Purchases.setLogLevel(Purchases.LOG_LEVEL.WARN);
    }
    await Purchases.overridePreferredLocale(uiLocale);
    configured = true;
    signedInUserId = appUserId;
    return true;
  } catch {
    try {
      configured = await Purchases.isConfigured();
    } catch {
      configured = false;
    }
    signedInUserId = configured ? appUserId : null;
    return configured;
  }
}

export function updateRevenueCatLocale(locale: string): Promise<void> {
  uiLanguage = locale;
  const task = enqueue(async () => {
    if (!configured) {
      return;
    }
    const loaded = await loadPurchases();
    if (!loaded) {
      return;
    }
    try {
      await loaded.default.overridePreferredLocale(revenueCatUiLocale(locale));
    } catch {
      // Locale is cosmetic. The purchase still uses the store sheet.
    }
  });
  identified = task.then(() => undefined);
  return task;
}

/** Serializes logIn and logOut. Skips a login when the store user is already that id. */
export function syncRevenueCatUser(userId: string | null): Promise<void> {
  const task = enqueue(() => applyIdentity(userId));
  identified = task.then(() => undefined);
  return task;
}

async function applyIdentity(userId: string | null): Promise<void> {
  if (!configurePromise) {
    await configureOnce(uiLanguage, userId);
    return;
  }
  const ready = await configurePromise;
  if (!ready) {
    signedInUserId = null;
    return;
  }
  const loaded = await loadPurchases();
  if (!loaded) {
    return;
  }
  const Purchases = loaded.default;
  try {
    const current = await Purchases.getAppUserID();
    const anonymous = await Purchases.isAnonymous();
    const action = shouldSyncStoreUser(current, userId, anonymous);
    if (action === 'login' && userId) {
      try {
        await Purchases.logIn(userId);
      } catch {
        signedInUserId = null;
        return;
      }
    } else if (action === 'logout') {
      try {
        await Purchases.logOut();
      } catch {
        signedInUserId = null;
        return;
      }
    }
    signedInUserId = userId;
  } catch {
    // The next auth event retries. Do not log the user id or the error payload.
  }
}

async function requireSignedIn(): Promise<'ready' | 'signed_out' | 'not_configured'> {
  await whenStoreIdentified();
  return storePurchaseGate({ configured, userId: signedInUserId });
}

async function currentPackages(): Promise<OfferingPackage[]> {
  const loaded = await loadPurchases();
  if (!loaded) {
    return [];
  }
  const offerings = await loaded.default.getOfferings();
  return (offerings.current?.availablePackages ?? []).map((pkg) => ({
    identifier: pkg.identifier,
    packageType: pkg.packageType,
    product: {
      identifier: pkg.product.identifier,
      priceString: pkg.product.priceString,
    },
  }));
}

export async function loadStorePrices(): Promise<Partial<Record<PlanProductCode, string>>> {
  await whenStoreIdentified();
  if (!configured) {
    return {};
  }
  try {
    const prices = pricesFromPackages(await currentPackages(), PLAN_PRODUCT_CODES);
    const typed: Partial<Record<PlanProductCode, string>> = {};
    for (const code of PLAN_PRODUCT_CODES) {
      const price = prices[code];
      if (price) {
        typed[code] = price;
      }
    }
    return typed;
  } catch {
    return {};
  }
}

async function recordIntent(planId: string, productCode: PlanProductCode): Promise<string | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.functions.invoke('start-store-purchase', {
    body: { planId, productCode },
  });
  if (error || !data || typeof data !== 'object') {
    return null;
  }
  const intentId = (data as { ok?: boolean; intentId?: unknown }).intentId;
  return (data as { ok?: boolean }).ok === true && typeof intentId === 'string' ? intentId : null;
}

async function closeIntent(intentId: string): Promise<void> {
  if (!supabase) {
    return;
  }
  try {
    await supabase.functions.invoke('start-store-purchase', {
      body: { action: 'cancel', intentId },
    });
  } catch {
    // Best effort. A later purchase closes any intent still open for this account.
  }
}

async function appUserMatchesSession(loaded: PurchasesModule): Promise<boolean> {
  if (!supabase) {
    return false;
  }
  try {
    const sessionUserId = (await supabase.auth.getSession()).data.session?.user.id ?? null;
    const current = await loaded.default.getAppUserID();
    if (storeUserMatchesSession(current, sessionUserId)) {
      return true;
    }
    await syncRevenueCatUser(sessionUserId);
    const refreshed = await loaded.default.getAppUserID();
    return storeUserMatchesSession(refreshed, sessionUserId);
  } catch {
    return false;
  }
}

export async function purchasePlan(input: {
  productCode: PlanProductCode;
  planId: string;
}): Promise<SubscriptionPurchaseResult> {
  const gate = await requireSignedIn();
  if (gate !== 'ready') {
    return { ok: false, reason: gate };
  }
  const loaded = await loadPurchases();
  if (!loaded) {
    return { ok: false, reason: 'unavailable' };
  }
  const intentId = await recordIntent(input.planId, input.productCode);
  if (!intentId) {
    return { ok: false, reason: 'error' };
  }
  try {
    await loaded.default.setAttributes({ plan_id: input.planId });
  } catch {
    // The intent row is the plan binding. The attribute is only a hint.
  }
  let buying = false;
  try {
    const offerings = await loaded.default.getOfferings();
    const available = offerings.current?.availablePackages ?? [];
    const selected = packageForProduct(
      available.map((pkg) => ({
        identifier: pkg.identifier,
        packageType: pkg.packageType,
        product: {
          identifier: pkg.product.identifier,
          priceString: pkg.product.priceString,
        },
        source: pkg,
      })),
      input.productCode,
    );
    if (!selected) {
      return { ok: false, reason: 'unavailable' };
    }
    const aligned = await appUserMatchesSession(loaded);
    if (!aligned) {
      await closeIntent(intentId);
      return { ok: false, reason: 'error' };
    }
    buying = true;
    await loaded.default.purchasePackage(selected.source);
    return { ok: true };
  } catch (error) {
    const reason = purchaseOutcome(error);
    if (buying && (reason === 'cancelled' || reason === 'error')) {
      await closeIntent(intentId);
    }
    return { ok: false, reason };
  }
}

/**
 * Buys a consumable credit pack. The product is resolved by identifier via
 * Purchases.getProducts, then purchaseStoreProduct. If the store has no
 * product, the fallback is offerings.all.credits. The client never grants credits.
 */
export async function purchaseCredits(
  productCode: CreditPackCode,
): Promise<SubscriptionPurchaseResult> {
  const gate = await requireSignedIn();
  if (gate !== 'ready') {
    return { ok: false, reason: gate };
  }
  const loaded = await loadPurchases();
  if (!loaded) {
    return { ok: false, reason: 'unavailable' };
  }
  const store = loaded.default as unknown as {
    getProducts: (ids: string[]) => Promise<Array<{ identifier: string }>>;
    purchaseStoreProduct: (product: { identifier: string }) => Promise<unknown>;
    getOfferings: () => Promise<{
      all: Record<string, { availablePackages: Array<{ product: { identifier: string } }> }>;
    }>;
  };
  const aligned = await appUserMatchesSession(loaded);
  if (!aligned) {
    return { ok: false, reason: 'error' };
  }
  try {
    const products = await store.getProducts([productCode]);
    const exact = products.find((product) => product.identifier === productCode);
    if (exact) {
      await store.purchaseStoreProduct(exact);
      return { ok: true };
    }
    const offerings = await store.getOfferings();
    const fallback = offerings.all.credits?.availablePackages.find(
      (pack) => pack.product.identifier === productCode,
    );
    if (!fallback) {
      return { ok: false, reason: 'unavailable' };
    }
    await store.purchaseStoreProduct(fallback.product);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: purchaseOutcome(error) };
  }
}

export async function restorePurchases(): Promise<RestoreResult> {
  const gate = await requireSignedIn();
  if (gate !== 'ready') {
    return { ok: false, reason: gate };
  }
  const loaded = await loadPurchases();
  if (!loaded) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const aligned = await appUserMatchesSession(loaded);
    if (!aligned) {
      return { ok: false, reason: 'error' };
    }
    const info = await loaded.default.restorePurchases();
    return { ok: true, found: customerHasStorePurchase(info) };
  } catch (error) {
    return { ok: false, reason: purchaseOutcome(error) };
  }
}

/** Purchase history and store support. Not a subscription manager. */
export async function presentPurchaseHistory(): Promise<'shown' | 'unavailable' | 'signed_out'> {
  const gate = await requireSignedIn();
  if (gate === 'signed_out') {
    return 'signed_out';
  }
  if (gate !== 'ready') {
    return 'unavailable';
  }
  const ui = await loadUi();
  if (!ui) {
    return 'unavailable';
  }
  try {
    await ui.default.presentCustomerCenter();
    return 'shown';
  } catch {
    return 'unavailable';
  }
}
