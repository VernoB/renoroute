# Parité mobile / web

Même code Expo (`apps/mobile`) pour iOS, Android et le web (`expo start --web`). `apps/landing` est le site vitrine, pas l'app.

| Fonction | Mobile | Web | Tests | Notes |
|---|---|---|---|---|
| Accueil / onboarding animé | ✅ | ✅ | RNTL + Maestro `onboarding.yaml` | Reduce motion : fondu court. Vidéo Android dans `docs/media/`. |
| Connexion sociale + OTP + confiance | ✅ | ✅ | RNTL FR/EN, `otp-code.test.ts`, Playwright `e2e/web-auth.spec.ts` et `e2e/web-parity.spec.ts` | Apple seulement sur iOS (guideline 4.8). Google, Facebook et TikTok : logos locaux et couleurs officielles. Même utilisateurs Auth sur le projet `ujqqgsxpnwrqyqsosdnt`. Redirects web locaux, preview et production : `docs/auth-setup.md` et `supabase/config.toml` (le push production n'est pas fait par l'agent). Le test navigateur hors ligne garde la clé anon `replace-e2e`. Le test de parité lit le code OTP dans Inbucket/Mailpit local (`127.0.0.1:54324`) quand `supabase status` répond. |
| Consentements non pré-cochés | ✅ | ✅ | RNTL | Feuille « en savoir plus » vers `privacy.html` / `terms.html`. |
| Sélecteur de province | ✅ | ✅ | `canada.test.ts`, RNTL, Playwright `e2e/web-auth.spec.ts` | Liste cherchable en feuille du bas. Le nom de la province est au-dessus du badge. Le préfixe postal reste dans son champ. La province suggérée est présélectionnée. Le badge et la note sur les fournisseurs viennent du même enregistrement. Le Nouveau-Brunswick et la Nouvelle-Écosse sont « entièrement couvert » / « Fully covered » (`0012` : programmes ouverts publiés, Nova Scotia Power publié). Ailleurs : « programmes fédéraux seulement », note sur les fournisseurs, et bouton de liste d'attente. Jamais le GPS. `/(auth)/e2e` est le profil seulement. Les photos d'essai sont sur `/(auth)/e2e-photo`. Les deux ne s'ouvrent que si `EXPO_PUBLIC_E2E=1` et que l'environnement n'est ni `preview` ni `production`. |
| Liste d'attente hors NB/NS | ✅ | ✅ | pgTAP `0009_coverage.sql` | Courriel + province + consentement seulement. |
| Estimation et plan | ✅ | ✅ | unitaires existants | Avis d'affiliation selon la province. Défaut NB inchangé. |
| Photos S08/S09 | ✅ | ✅ | `prepare-photo`, `web-photo-picker.test.ts`, RNTL `plan-screen.test.tsx` + `plan-item-screen.test.tsx`, Playwright `e2e/web-auth.spec.ts` et `e2e/web-desktop-layout.spec.ts` | Web : `<input type="file" accept="image/*" capture="environment">` et dépôt. Même chemin Storage et EXIF. Playwright ouvre `/e2e-photo`, pas l'écran profil. L'aperçu est vérifié, pas l'envoi Storage (session requise). Entrées `plan-add-photos` (S13) et `plan-item-add-photos` (S14) vers `/(app)/photos`. |
| Avant / après (M3-10) | ✅ | ✅ | `visualize-client.test.ts` | Carte existante sur l'item du plan. |
| Subventions | ✅ | ✅ | checklist + seed | Brouillons `draft` cachés (`is_published` faux). |
| Paiement | ✅ | ✅ | `begin-payment.test.ts`, `channel.test.ts`, Deno `payment-event.test.ts` (une entitlement, deux lecteurs, remboursement Stripe et RevenueCat), Playwright `e2e/web-parity.spec.ts`, Maestro `paywall.yaml` | Web : Stripe Checkout en mode test seulement (`sk_test_`, URL `cs_test_`). iOS/Android : RevenueCat, aucun lien vers le checkout. Canada : Apple 3.1.1(a) et le programme Google Play de lien externe ne couvrent pas ce storefront (sources dans `docs/05-security.md`, relu 2026-11-25). `plans.unlocked_at` est la même colonne des deux côtés. |
| Suppression de compte | ✅ | ✅ | pgTAP `0007` | Page `delete-account.html` en plus. |
| FR/EN | ✅ | ✅ | `keys.test.ts` | Chaque clé existe en fr-CA et en en-CA. |
| Admin A01–A04 | ✅ (Expo web) | ✅ | RNTL | Filtre par province. L'admin est prévu sur Expo web (ADR-004). |
| Maestro Android + Playwright web | ✅ partiel | ✅ | `pnpm test:web` (hors `pnpm test`) | Playwright Chromium : connexion hors ligne, et parité OTP/onboarding/checkout si Supabase local tourne. Pas dans le job CI `pnpm test` (installation Chromium séparée). Maestro : `app-launches`, `email-otp`, `onboarding`, `paywall` (pas de carte, pas de lien Stripe), relancés seulement si un émulateur est disponible. |

Une tâche n'est terminée que si Mobile et Web sont ✅, ou si l'écart et le repli sont écrits dans cette table.
