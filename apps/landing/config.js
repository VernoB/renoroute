/* config.js — THE single configuration spot for the landing page.
 * Brand values MIRROR packages/shared/src/config/brand.ts (rename the app there AND here).
 * Contains NO secrets: the Supabase anon/publishable key is public by design (RLS = insert-only).
 * Same project as the mobile app and Expo web: ujqqgsxpnwrqyqsosdnt.
 * Deploy fills supabaseUrl / supabaseAnonKey from EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY. Do not point this form at a second database.
 */
window.RR_CONFIG = {
  brand: {
    name: 'RenoRoute',              // mirror of BRAND.name — same spelling in FR and EN
    nameParts: ['Reno', 'Route'],   // logo wordmark split (second part in primary colour)
    legalEntity: 'Phaneroo Ventures',  // TODO(verify) — kept from the original landing page
  },
  siteUrl: 'https://vernob.github.io/renoroute/', // project site; the workflow rewrites this from GITHUB_REPOSITORY at deploy time
  contactEmail: 'support@renoroute.app', // mirror BRAND.supportEmail — placeholder until inbox confirmed

  // Price test: ?p=49 or ?p=99 (anything else -> defaultPrice)
  prices: ['49', '99'],
  defaultPrice: '49',
  defaultLocale: 'fr', // same default as the app (EXPO_PUBLIC_DEFAULT_LOCALE)

  // ---- Form endpoint -------------------------------------------------------
  // mode: 'auto' picks the first configured option in this order:
  //   1. 'supabase' — POST to <supabaseUrl>/rest/v1/waitlist (table from supabase/migrations/0002_waitlist.sql)
  //   2. 'post'     — POST form-encoded to any endpoint you own (postUrl)
  //   3. 'mailto'   — fallback: opens the visitor's email app pre-filled to contactEmail
  //   4. 'none'     — nothing configured: the page says sign-ups are not open yet (never fakes success)
  form: {
    mode: 'auto',
    supabaseUrl: '',      // e.g. 'https://abcd1234.supabase.co'
    supabaseAnonKey: '',  // public anon / publishable key (NEVER the service_role key)
    postUrl: '',
  },

  // Optional analytics hook (Meta Pixel / Plausible / PostHog) — leave null until added.
  onLead: null, // function ({ price, lang, intent }) {}
};
