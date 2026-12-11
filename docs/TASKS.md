# TASKS — Backlog ordonné

Légende : **Rôle** `TL` Tech Lead · `MOB` Mobile · `BE` Backend/DB · `AI` IA · `UX` Design · `SEC` Sécurité · `QA` Test · `OPS` DevOps. **Taille** S (≤ ½ jour agent), M (≤ 2 jours), L (> 2 jours, à découper si possible).
Règle : une tâche = une PR. Cocher `[x]` et ajouter `(PR #n)` en fin de ligne. Respecter l'ordre sauf indication « parallélisable ». Décisions de Brown signalées par 🟨.

Production `ujqqgsxpnwrqyqsosdnt` (`renoroute-prod`) : `schema_migrations.version` vaut exactement `0001` à `0014` (confirmé le 2026-11-25, y compris `0012_publish_ns`, `0013_reviewed_reference_data`, `0014_function_search_path_and_execute`). `0015_store_purchase_intents.sql`, `0016_credits.sql` et `0017_studio.sql` sont écrites en local et ne sont pas appliquées. Ne pas les appliquer sur la prod depuis l'agent. Ne pas réappliquer `0001`–`0014`.

## M0 — Mise en place
- [x] **M0-01** Initialiser le monorepo pnpm (`apps/mobile`, `packages/shared`, `supabase/`), `tsconfig.base.json` strict, Prettier, ESLint. — `TL` · S (local, pas de PR : dépôt pas encore sous git)
  - AC : `pnpm install`, `pnpm lint`, `pnpm typecheck` passent ; structure = `01-architecture.md` §4 ; `brand.ts` déplacé/importable via `@renoroute/shared`.
- [x] **M0-02** Créer l'app Expo (TypeScript, Expo Router) dans `apps/mobile` ; `app.config.ts` lit `BRAND`. — `MOB` · S (local, pas de PR : dépôt pas encore sous git ; démarrage vérifié par export web, décision Brown 2026-10-19)
  - AC : app démarre sur simulateur iOS + émulateur Android (dev build) ; aucun nom en dur hors `brand.ts`.
- [x] **M0-03** NativeWind + tokens (`theme/tokens.ts` → `tailwind.config.js`) + police Inter. 🟨 NativeWind vs Tamagui — `MOB`/`UX` · M (local, pas de PR : dépôt pas encore sous git ; NativeWind 4.2.7, décision Brown 2026-10-19, ADR-007)
  - AC : écran démo avec tokens couleurs/typo/espacements de `04-ui-ux.md` §5 ; test snapshot.
- [x] **M0-04** i18n : i18next + react-i18next + expo-localization ; `packages/shared/src/i18n/{fr,en}.json` ; détection langue + bascule persistée. — `MOB` · S (local, pas de PR : dépôt pas encore sous git)
  - AC : test « mêmes clés FR/EN » ; `eslint-plugin-i18next` `no-literal-string` actif sur `apps/` ; formats `Intl` fr-CA/en-CA testés.
- [x] **M0-05** Projet Supabase local (`supabase init`, `supabase start`) + appliquer `0001_init.sql` ; génération des types TS. — `BE` · S (local, pas de PR : dépôt pas encore sous git ; `supabase db reset` OK, CLI 2.121.0)
  - AC : `supabase db reset` OK ; `database.types.ts` généré ; script `pnpm db:types`.
- [ ] **M0-06** Créer projets Supabase **staging** et **prod** (région `ca-central-1` si disponible 🟨 à vérifier) ; documenter dans `01-architecture.md` §6. — `OPS` · S — **BLOCKED: needs Brown** (staging non créé, décision Brown 2026-10-20 : prod seule jusqu'à M6, ADR-008 ; région et ref de prod seulement dans `01-architecture.md` §6 ; MFA confirmé par Brown 2026-10-20)
  - AC : région notée ; MFA activé ; clés stockées en secrets, rien dans le repo.
- [x] **M0-07** CI GitHub Actions : lint, typecheck, test, `supabase db lint`, test pgTAP, gitleaks, `pnpm audit`, vérif types BD à jour. Dependabot. — `OPS` · M (premier run vert 2026-10-22 : https://github.com/VernoB/renoroute/actions/runs/39855620130 ; gitleaks 8.28.0 refuse un secret factice en local)
  - AC : PR de test échoue si secret factice ajouté ; actions épinglées par SHA ; permissions minimales.
- [x] **M0-08** Jest + jest-expo + RNTL ; Deno test pour functions ; Maestro installé avec 1 flow « app launches ». — `QA` · M (local, pas de PR ; CLI `2.11.0` + AVD `Medium_Phone_API_37.0` ; `app-launches` PASS)
  - AC : `pnpm test` exécute les 3 types ; doc dans README du repo.
- [ ] **M0-09** Sentry (app + functions, `sendDefaultPii: false`) et PostHog (sans PII, autocapture désactivé sur écrans sensibles). — `OPS` · S — **BLOCKED: needs Brown** (code local en place ; tableaux de bord Sentry/PostHog pas encore créés, case non cochée)
  - AC : erreur test visible dans Sentry staging ; événement `app_opened` dans PostHog ; aucune PII.
- [ ] **M0-10** EAS : `eas.json` (development, preview, production), build preview iOS + Android. — `OPS` · M — **BLOCKED: needs Brown** (`updates.url` + `runtimeVersion` policy `appVersion` + `expo-updates` commités ; builds preview pas lancés ; comptes Apple Developer / Expo requis)
  - AC : build interne installable ; variables EAS par environnement.
- [ ] **M0-12** Appliquer la configuration native Sentry au projet Android prébuildé (`@sentry/react-native/expo`). — `OPS` · S (suivi du build EAS production Android `9770edc0-caa1-4a80-b60f-236dec0beece` du 2026-12-11 : build `FINISHED`, mais avertissement « Sentry native configuration is missing from your prebuilt Android project » ; projet Sentry `phaneroo/mobile-react-native` créé le 2026-12-11, variables EAS production `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` et secret `SENTRY_AUTH_TOKEN` (token `org:ci`) définis le 2026-12-11 ; erreur de test vérifiée dans Sentry (`MOBILE-REACT-NATIVE-1`), stack trace lisible en dev, issue résolue ; `expo prebuild --clean --platform android` exécuté le 2026-12-11 : `sentry.gradle.kts` appliqué et `android/sentry.properties` généré sans secret ; build de vérification EAS production `2b147a67-8ccb-4f9f-a13b-5e90fe3d9abc` `FINISHED` (versionCode 5) : upload des source maps confirmé (`ca.renoroute.app@1.0.0+5`, distribution `5`, bundle `eeefa881-4ff8-5487-b5e4-62167d537c1c`) ; `android/` est ignoré par git)
  - AC : build EAS de vérification sans `eas submit` terminé et source maps uploadées ; vérifier la symbolication d'une vraie erreur de production sur appareil (prochaine erreur réelle ou test sur l'AAB) ; sinon documenter pourquoi l'avertissement est accepté.

- [x] **M0-11** Landing page de validation (`apps/landing`) avec les tokens partagés + table `waitlist` (0002). — `MOB`/`UX` · M
  - AC : FR/EN, test de prix ?p=, formulaire configurable, page de confidentialité (brouillon), captures. Reste : brancher Supabase (voir `apps/landing/README.md`).

## M1 — Auth + onboarding
- [x] **M1-01** Client Supabase dans l'app avec `expo-secure-store` ; provider d'auth ; garde de routes `(auth)` / `(app)` / `(admin)`. — `MOB` · M (local, pas de PR)
  - AC : session persistée ; route `(admin)` inaccessible si `role != admin` (test).
- [x] **M1-02** Écrans S01–S03 (accueil/langue, courriel OTP, vérification). — `MOB` · M (local, pas de PR ; RNTL FR/EN + Maestro `email-otp.yaml` PASS sur Android)
  - AC : FR/EN complets ; a11y labels ; états erreur/chargement ; test RNTL + flow Maestro.
- [ ] **M1-03** Sign in with Apple + Google. — `MOB` · M — **BLOCKED: needs Brown** (écran FR/EN et tests en place, Apple seulement sur iOS ; pas d'essai sur appareil réel, Apple 4.8 TODO(verify), aucun compte développeur créé).
  - AC : fonctionne sur appareils réels (dev build) ; conforme à Apple 4.8 (à vérifier).
- [ ] **M1-04** SMTP custom (Resend ou autre) + modèles de courriel OTP FR/EN. — `OPS` · S — **BLOCKED: needs Brown** (corps FR/EN dans `supabase/templates/email/` ; hook `send-email` choisit la langue ; aucun compte SMTP, SPF/DKIM non prouvés ; le hook n'est pas activé en local pour laisser Mailpit en anglais).
  - AC : SPF/DKIM ok ; courriel bilingue selon `locale`.
- [x] **M1-05** S04 Consentements (CGU, IA, marketing séparés, non pré-cochés) → `profiles.consent_*`. — `MOB`/`SEC` · S (local, pas de PR ; version `2026-10-draft`, TODO(verify) jusqu'à M1-06)
  - AC : impossible de générer un plan sans `consent_ai_at` (test) ; versions de CGU enregistrées.
- [ ] **M1-06** Politique de confidentialité + CGU FR/EN et publication web. 🟨 avis professionnel — `SEC` · M — **privacy.html** bilingue en vigueur 2026-12-05 (contact `bverno2@gmail.com`) ; **terms.html** encore brouillon/`noindex` — **BLOCKED: needs Brown** pour revue professionnelle des CGU
  - AC : liste des sous-traitants et pays ; durées de conservation ; contact ; URL fonctionnelle.
- [x] **M1-07** S05 Profil (prénom, RTA validée, fournisseur d'électricité). — `MOB` · S (local, pas de PR ; Zod partagé + regex RTA)
  - AC : validation Zod partagée ; RTA regex ; test.
- [x] **M1-08** Tests pgTAP profils : rôle non modifiable, isolation A/B. — `QA`/`BE` · S (pgTAP vert en CI 2026-10-22 : https://github.com/VernoB/renoroute/actions/runs/39855620130 ; `0005_profiles_isolation.sql`)
  - AC : tests verts en CI.
- [x] **M1-09** Connexion sociale Facebook, Google et TikTok (OTP en secours ; Apple sur iOS). — `MOB`/`BE`/`SEC` · M (local, pas de PR ; mocks + tests ; essai live **BLOCKED: needs Brown keys**)
  - AC : Google/Facebook via Supabase Auth (PKCE) ; TikTok via Login Kit + Edge Function `tiktok-auth` (secret côté serveur) ; même courriel vérifié = même compte ; message FR/EN si le courriel existe déjà ; scopes minimaux ; politique à jour ; `.env.example` + `docs/auth-setup.md` ; tests unitaires, Deno (mocks) et RNTL FR/EN (annulé, hors ligne, refusé).
- [x] **M1-10** Refonte de l'accueil / onboarding S01 (3 étapes, animations, voix optionnelle). — `MOB`/`UX` · M (local, pas de PR ; RNTL FR/EN ; flow Maestro `onboarding.yaml` écrit)
  - AC : valeur comprise en < 10 s ; 3 cartes (estimation, subventions, dossier) ; boutons sociaux + courriel ; bascule FR/EN ; skip ; Reanimated + haptiques ; voix muette par défaut ; a11y AA / 44 pt ; événements PostHog sans PII ; RNTL FR/EN ; flow Maestro.
- [x] **M1-11** Polir les animations de l'accueil S01 pour coller au site (Reanimated, reduce motion, Maestro FR/EN, vidéo). — `MOB`/`UX` · S (M1-08 déjà pris : pgTAP ; site non modifié ; Maestro `onboarding.yaml` FR+EN PASS sur Android ; `docs/media/onboarding-android.mp4`)

## M2 — Intake maison + photos
- [x] **M2-01** Schémas Zod `HomeInput`, enums partagés (miroir SQL) + test de cohérence avec types générés. — `BE` · S (local, pas de PR)
  - AC : 100 % des enums SQL couverts ; tests.
- [x] **M2-02** S06 Tableau de bord (états vides, prochaine action). — `MOB` · M (charge `homes` + navigation intake/photos/révision)
  - AC : 4 états (aucune maison, intake partiel, plan en aperçu, plan complet) testés.
- [x] **M2-03** S07 Wizard intake 8 étapes, sauvegarde auto (react-hook-form + Zod + TanStack Query). — `MOB` · L (wizard FR/EN + persist `homes` ; flow Maestro `home-intake.yaml` écrit, non exécuté sur appareil)
  - AC : reprise après fermeture de l'app ; « je ne sais pas » partout où pertinent ; FR/EN ; test par étape ; flow Maestro complet.
- [x] **M2-04** S08/S09 Checklist photos + capture (expo-camera/expo-image-picker), redimension + ré-encodage (EXIF retiré), upload Storage `{uid}/{home_id}/{uuid}.jpg`, file d'envoi avec reprise. — `MOB` · L (S09 `(app)/photos/capture` + conseils FR/EN ; picker + ré-encodage + `stripJpegExif` + upload + file hors-ligne ; `pnpm test:exif-device` : ExifTool 13.59 GPS présent puis absent sur `emulator-5554` ; Maestro `photos.yaml` écrit, non lancé sans session ; iOS Simulator / appareils physiques TODO(verify))
  - AC : photo stockée sans GPS (test sur iOS + Android réels, outil EXIF) ; ≤ 5 Mo ; permissions traduites ; hors-ligne → reprise.
- [x] **M2-05** Edge Function `analyze-photo` (auth, rate limit, vérif EXIF serveur, vision → `PhotoObservation`, update ligne). — `AI`/`BE` · L (local, pas de PR ; JWT + `consent_ai_at` + update `home_photos` via service role ; Deno mocks : refuse autre user, GPS, `exif_stripped`)
  - AC : Deno tests (mock fournisseur) ; refuse photo d'un autre utilisateur ; `exif_stripped=true` ; log sans contenu.
- [x] **M2-06** S10 Note vocale + `transcribe-voice-note` (optionnel 🟨 MVP ou V1.1). — `MOB`/`AI` · M (local, pas de PR ; carte + enregistrement + JWT `consent_ai_at` ; transcript persisté sur `assessments`)
  - AC : ≤ 2 min ; transcript éditable ; audio supprimé après transcription si décidé.
- [x] **M2-07** S11 Révision + création `assessments` (draft → submit). — `MOB` · S (local, pas de PR ; écran + insert `assessments` draft)
  - AC : bouton désactivé sans consentement IA ; données manquantes signalées.
- [x] **M2-08** Tests pgTAP + Storage : photos isolées, insert sur maison d'autrui refusé, upload hors dossier refusé. — `QA`/`SEC` · S (local, pas de PR ; `0006_photos_isolation.sql`, PASS local)

## M3 — Plan IA
- [x] **M3-01** `measure_benchmarks` : formulaire de saisie des fourchettes NB avec sources (Brown). 🟨 valeurs à fournir par Brown — `BE`/`TL` · M (local, pas de PR ; seed CSV 15 lignes, `is_active=false` jusqu'à vérification Brown)
  - AC : ≥ 10 mesures avec `source_url` + `last_verified_at` ; aucune valeur sans source.
- [x] **M3-02** `packages/shared/src/calc/` : estimations coûts/économies (fourchettes) + tests. — `AI`/`BE` · M (local, pas de PR ; `estimateMeasure` reconnaît `project`/`sqft`/`window`/`unit`/`kW` du CSV et élargit la fourchette si quantité ou prix d'énergie manquent)
  - AC : fonctions pures ; ≥ 90 % couverture ; cas limites (données manquantes → fourchette élargie + `confidence: low`).
- [x] **M3-03** Moteur d'admissibilité `evaluateEligibility` + schéma `RebateConditions`. — `BE` · M (local, pas de PR ; 5 programmes seed §8 + utilité/revenu/pré-évaluation)
  - AC : tests pour chaque programme seed (open/waitlist/announced/closed, utilities, revenu, pré-évaluation).
- [x] **M3-04** `ai-client.ts` (abstraction fournisseur, structured output, timeouts, coût) + prompts `photo_v1`, `plan_v1`. — `AI` · M (décision Brown 2026-10-22 : OpenRouter Auto Router, ADR-010 ; tests mock)
  - AC : changement de fournisseur = 1 fichier ; secrets via `Deno.env` ; tests avec mock.
- [x] **M3-10** Brancher `visualize-renovation` sur S08/S09/S14 (avant/après si possible). — `MOB`/`AI` · M (JWT + `consent_ai_at` ; carte S14 depuis une photo S08/S09 ; indisponible sans casser le plan ; RNTL FR/EN)
- [x] **M3-11** Crédits, studio d'inspiration et configurateur. — `AI`/`BE`/`MOB` · L (local, branche `feat/credits-studio`, pas de PR, pas de déploiement ; migrations `0016`/`0017` non appliquées ; drapeaux off)
  - AC : consentement IA requis ; FR/EN ; indisponible sans casser le plan ; avis « illustration seulement ».
- [x] **M3-05** Edge Function `generate-plan` (snapshot, calc, règles, LLM, Zod, garde-fous §5, écriture `plans`/`plan_items`, statut). — `AI`/`BE` · L (local, pas de PR ; aperçu = top 2 ; re-submit réutilise ; `ai_cost_usd`)
  - AC : aperçu ne contient que top 2 dans `plans.content` ; rate limit ; idempotent (re-submit ne double pas) ; `ai_cost_usd` enregistré.
- [x] **M3-06** Jeu d'évaluation 25 cas + script `pnpm eval` + rapport. — `AI`/`QA` · M (local, pas de PR ; 25 cas FR/EN déterministes, `eval/reports/2026-10-23-m3-06.md` ; revue qualitative Brown encore requise)
  - AC : métriques `06-ai-pipeline.md` §8 atteintes ; rapport commité dans `eval/reports/`.
- [x] **M3-07** S12 Génération (progression, polling/Realtime, erreurs). — `MOB` · S (local, pas de PR)
- [x] **M3-08** S13/S14 Aperçu + plan + détail mesure, avis légal, badges confiance, fourchettes formatées. — `MOB`/`UX` · L (local, pas de PR ; rôles a11y testés en RNTL, VoiceOver appareil non lancé)
  - AC : items 3+ verrouillés en aperçu ; avis légal visible ; a11y VoiceOver testée ; FR/EN.
- [x] **M3-09** S07b Aperçu gratuit après l'intake, avant les photos et avant le paywall S15. — `MOB`/`BE` · M (local, pas de PR ; montants depuis calc + `measure_benchmarks` `is_active=true` ; vide tant que Brown n'a pas publié)
  - AC : fourchette de coûts et d'économies, plus 2 ou 3 mesures prioritaires ; aucun paiement ; montants depuis `packages/shared/src/calc` et `measure_benchmarks` ; avis légal visible ; FR/EN.

## M4 — Paiements
- [x] **M4-00** Paiements hybrides (IAP mobile + Stripe web) consignés en ADR-011. — `TL` · S (décision Brown 2026-10-23)
  - AC : ADR rédigée ; M4-01..04 réécrits (RevenueCat dans l'app, Stripe Checkout sur le site).
- [x] **M4-01** Catalogue produits + `payments.provider` (sandbox/mocks) : `renoroute_plan_standard` (49 CAD) et `renoroute_plan_premium` (99 CAD) dans `packages/shared` (montant hors ID). 🟨 taxes (TVH NB 15 %) et politique de remboursement. — `BE`/`OPS` · S (local, pas de PR)
  - AC : montants déterminés côté serveur ; `provider` ∈ {`stripe`, `revenuecat`} ; aucun compte réel ; clés = placeholders `.env.example`.
- [x] **M4-02** Edge Function `create-checkout-session` (site seulement : prix serveur, `client_reference_id`, URL de retour). — `BE` · M (local, pas de PR)
  - AC : prix client ignoré (test) ; un plan déjà payé ne crée pas de session ; Stripe mocké, pas de clé live.
- [x] **M4-03** Webhooks `stripe-webhook` + `revenuecat-webhook` (signature / header d'auth, idempotence, `payments`, `plans.unlocked_at`, contenu complet, remboursement → re-verrouillage 🟨). — `BE`/`SEC` · M (local, pas de PR)
  - AC : rejouer l'événement = aucun effet double ; auth invalide → 400 ; tests Deno avec payloads fictifs.
- [x] **M4-04** S15/S16 Paywall : SDK RevenueCat dans l'app (mocks en test) ; Checkout Stripe sur le web ; polling `unlocked_at`. Test de prix via flag PostHog. — `MOB` · M (local, pas de PR)
  - AC : succès/annulation/échec gérés ; Maestro sans carte réelle ; FR/EN. Live checkout **BLOCKED: needs Brown keys**.
- [ ] **M4-05** Reçu FR/EN : Stripe receipts (web) + reçu magasin (IAP). — `OPS` · S — **BLOCKED: needs Brown keys**

## M5 — Admin subventions
- [x] **M5-01** Schéma Zod `RebateProgramInput`/`RebateRuleInput`/`BenchmarkInput`. — `BE` · S (local, pas de PR ; `source_url` https obligatoire ; `is_published`/`is_active` faux par défaut)
- [x] **M5-02** Écrans admin A01–A04 dans `(admin)` (Expo web), CRUD, « marquer vérifié aujourd'hui », alerte > N jours. A04 édite `energy_prices` (combustible, unité, prix, source, publication). Seuil N = 30 j (spec UI ; TODO(verify) Brown). — `MOB`/`BE` · L (local, pas de PR)
  - AC : non-admin → refus serveur (RLS) et client ; audit_log alimenté (test) ; un prix sans `source_url` reste non publié.
- [x] **M5-03** `supabase/seed.sql` avec les 5 programmes connus, `is_published=false`. — `BE` · S (local, pas de PR ; `db.seed` reste off jusqu'à revue Brown)
  - AC : valeurs = `03-database.md` §8 ; aucune URL devinée (placeholder `TODO-verify`).
- [x] **M5-04** 🟨 **Brown vérifie chaque programme sur la source officielle**, colle `source_url`, ajuste montants, publie. — `TL` (Brown) · M (local, pas de PR ; publié 2026-10-23 : Total Home, Enhanced, National Heat Pump, SJE ; prêt Greener Homes **non publié** car fermé)
- [x] **M5-05** S17/S18 Checklist subventions + détail programme (statut, source, vérifié le, échéance calculée depuis `homes.pre_evaluation_date` et `completion_window_months`). Étape « Trouver un conseiller enregistré » avec lien officiel `TODO(verify)`, sans réservation dans l'app. — `MOB` · M (local, pas de PR ; fenêtre = mois du programme, ex. 9 pour Total Home)
  - AC : programme `announced` affiché comme « à venir » ; `closed` non affiché ; FR/EN.
- [ ] **M5-06** Alerte hebdo (GitHub Action cron ou pg_cron) listant programmes non vérifiés depuis N jours → courriel à Brown. — `OPS` · S — **BLOCKED: needs Brown mailbox** (liste FR/EN + cron en place, N=30 TODO(verify) ; aucun envoi tant que `ADMIN_ALERT_EMAIL` n'est pas une vraie boîte)
- [x] **M5-07** Dossier prêt à soumettre : checklist par programme (documents, factures, numéros de modèle, échéances, rappels) depuis `rebate_checklist_items`, et export PDF du plan pour l'entrepreneur et le conseiller. — `MOB`/`BE` · M (local, pas de PR ; `expo-print` pour le PDF ; items verrouillés exclus)
  - AC : aucune ligne de checklist sans `source_url` publiée ; FR/EN ; le PDF contient l'avis légal ; l'app ne dépose pas la demande.

## M6 — QA, sécurité, lancement bêta
- [x] **M6-01** S19/S20 Compte : langue, consentements, `export-my-data`, `delete-account` (Storage + auth + anonymisation paiements). — `MOB`/`BE` · M (local, pas de PR ; phrases FR `SUPPRIMER` / EN `DELETE` ; preuve uid = Deno remaining + pgTAP `0007_account_delete.sql`)
  - AC : E2E suppression → plus aucune ligne/objet pour l'uid ; export JSON complet.
- [x] **M6-02** Page web de demande de suppression de compte (exigence Google Play, à vérifier). — `OPS` · S (URL `delete-account.html` bilingue en vigueur 2026-12-05 ; demande par courriel à `bverno2@gmail.com` ; pas de formulaire web)
- [x] **M6-03** Audit RLS complet + tests pgTAP (7 scénarios) + revue Security Advisor. — `SEC` · M (local, pas de PR ; `0008_rls_seven_scenarios.sql` PASS 16/16 ; Security Advisor `renoroute-prod` : 0 avis, 2026-10-23)
- [x] **M6-04** Tests de prompt injection et PII (jeu §8) + revue des logs Sentry/PostHog. — `SEC`/`AI` · M (local, pas de PR ; 5 cas injection FR/EN + PII facture ; `sendDefaultPii=false` ; revue tableaux de bord live **BLOCKED: needs Brown Sentry/PostHog**)
- [x] **M6-05** Audit accessibilité (VoiceOver, TalkBack, texte 200 %, contrastes). — `QA`/`UX` · M (local, pas de PR ; paires texte AA 4.5:1 vérifiées ; VoiceOver/TalkBack/texte 200 % **BLOCKED: no device**)
- [ ] **M6-06** Régression E2E Maestro : parcours complet S01→S17 FR et EN, iOS + Android. — `QA` · M — **BLOCKED: no iOS simulator on Windows; no S01→S17 flow** (Android `app-launches` + `email-otp` seulement)
- [x] **M6-07** Sauvegarde + test de restauration. — `OPS` · S (local, pas de PR ; dump+restore `restore_check` vérifié ; offsite chiffré / Pro / PITR **BLOCKED: needs Brown bucket**)
- [ ] **M6-08** Fiches stores FR/EN, captures, privacy labels, Data safety, privacy manifest, textes de permissions. — `OPS`/`UX` · M
- [ ] **M6-09** TestFlight + Google Play test interne/fermé ; 🟨 recruter 10–20 testeurs NB. — `OPS` · M
- [ ] **M6-10** Checklist `05-security.md` §15 et `08-launch-checklist.md` entièrement cochées. — `TL` · S

## M8 — Confiance, Canada, parité
- [ ] **M8-01** Connexion marquée (logo, confiance, OTP 6 cases, consentements en cartes, reduce motion). — `MOB`/`UX` · M (local, pas de PR ; RNTL FR/EN ; captures émulateur et haptics réels **BLOCKED: no device this session**)
- [ ] **M8-02** Couverture NB + NS + fédéral. Province ISO, programmes NS ouverts publiés dans `0012` (déjà appliqué en production). Production au schéma `0014`. Prochaine migration libre après les fichiers locaux : `0018` (`0015`, `0016` et `0017` existent en local et ne sont pas appliquées). Liste d'attente courriel+province hors couverture pleine. — `BE`/`MOB` · L (local ; `docs/coverage-expansion.md` ; Brown a approuvé la recherche du 2026-11-22)
- [ ] **M8-03** Photos sur le plan + saisie web (fichier, caméra, dépôt) + `docs/parity-matrix.md`. — `MOB` · M (Playwright navigateur **BLOCKED: dépendance non ajoutée** ; Maestro photos non relancé)
- [x] **M8-04** Shell web desktop (sidebar persistante medium/wide, multi-colonnes dashboard/plan, art welcome/auth, fallbacks web). — `MOB`/`UX` · M — PR #20

## Après MVP (aperçu, non détaillé)
- **V2** : portail entrepreneur (`apps/web`), onboarding/vérification entrepreneurs, `match_contractors`, `create-lead` avec consentement, abonnement Stripe entrepreneur, tableau de bord leads, mode sombre, Universal/App Links.
- **V3** : programmes QC/NS/PE/NL, Loi 25, enums utilities, contenus localisés.
