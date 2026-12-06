# Auth sociale — ce que Brown doit créer

Rien ici n'est un compte déjà ouvert. **Ne pas commiter de clé.** Les seules valeurs versionnées sont les `replace-…` de `.env.example`. L'essai live reste **BLOCKED: needs Brown keys**.

Schéma de l'app : `renoroute://` (`packages/shared/src/config/brand.ts`). Redirect natif : `renoroute://auth/callback`.

## 1. Google Cloud (iOS, Android, Web)

1. Ouvrir Google Cloud Console → APIs & Services → Credentials.
2. Créer **trois** clients OAuth 2.0 :
   - Web application
   - iOS (`ca.renoroute.app`)
   - Android (`ca.renoroute.app` + empreinte SHA-1 du keystore de Brown)
3. Redirect Web / Supabase : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback` et, en local, `http://127.0.0.1:54321/auth/v1/callback`.
4. Origines JavaScript web : `http://127.0.0.1:8081`, `http://localhost:8081`, `http://127.0.0.1:8091`, `http://localhost:8091`, `https://renoroute.app`, `https://preview.example.com` (**TODO(verify)** pour le hôte preview).
5. Redirect natif : `renoroute://auth/callback`
6. Scopes : `openid`, `email`, `profile` seulement.
7. Coller l'id Web dans `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` et l'id iOS dans `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (`.env.local` + secrets EAS). Activer le fournisseur Google dans Supabase Auth avec le **secret Web** (secret Supabase, jamais dans l'app).

## 2. Meta (Facebook Login)

1. Ouvrir Meta for Developers → créer une app « Consommateur ».
2. Ajouter le produit **Facebook Login**.
3. Redirect fournisseur : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback` et `http://127.0.0.1:54321/auth/v1/callback`. L'app renvoie ensuite vers `renoroute://auth/callback` ou `http://127.0.0.1:8081/auth/callback`.
4. Permissions : `email`, `public_profile` seulement.
5. Coller l'App ID dans `EXPO_PUBLIC_FACEBOOK_APP_ID`. App Secret → secrets Supabase (fournisseur Facebook). Jamais dans l'app.

## 3. TikTok for Developers (Login Kit)

TikTok n'est **pas** un fournisseur natif Supabase. L'app ouvre Login Kit (OAuth 2.0 + PKCE). L'Edge Function `tiktok-auth` échange le code.

1. Ouvrir TikTok for Developers → créer une app Login Kit.
2. Redirect : `renoroute://auth/callback`, plus les callbacks web listés en section 5b (`http://127.0.0.1:8081/auth/callback`, `http://localhost:8081/auth/callback`, `https://renoroute.app/app/auth/callback`, `https://preview.example.com/auth/callback`).
3. Scopes demandés : `user.info.basic`. **TODO(verify)** : le nom exact du scope courriel chez TikTok ; sans courriel, l'app refuse et propose l'OTP.
4. Client key → `EXPO_PUBLIC_TIKTOK_CLIENT_KEY`.
5. Client secret → `supabase secrets set TIKTOK_CLIENT_SECRET=…` seulement.

## 4. Apple (iOS uniquement)

Guideline 4.8 **TODO(verify)** : si une connexion sociale tierce est offerte sur iOS, Sign in with Apple (ou une option équivalente) doit l'être aussi.

1. Apple Developer → Services ID + clé Sign in with Apple.
2. Redirect : `{SUPABASE_URL}/auth/v1/callback`
3. Coller le Services ID dans `EXPO_PUBLIC_APPLE_SERVICE_ID`. Secret → Supabase Auth.

## 5. Supabase Auth — projet `ujqqgsxpnwrqyqsosdnt`

Un seul projet pour l'app mobile, Expo web et la liste d'attente du site. URL publique : `https://ujqqgsxpnwrqyqsosdnt.supabase.co`. Aucune seconde base.

1. Authentication → Providers : activer Email (OTP), Google, Facebook, Apple.
2. Authentication → URL Configuration :
   - Site URL : `https://renoroute.app/app` (app web sur le domaine personnalisé GitHub Pages).
   - Redirect URLs, une ligne chacune :
     - `http://127.0.0.1:8081/auth/callback`
     - `http://localhost:8081/auth/callback`
     - `http://127.0.0.1:8091/auth/callback`
     - `http://localhost:8091/auth/callback`
     - `https://renoroute.app/app/auth/callback`
     - `https://vernob.github.io/renoroute/app/auth/callback` (legacy, à retirer après la bascule)
     - `https://preview.example.com/auth/callback`
     - `renoroute://auth/callback`
3. Secrets Edge : `TIKTOK_CLIENT_SECRET` (et `TIKTOK_CLIENT_KEY` si différent de la valeur publique).
4. `tiktok-auth` a `verify_jwt = false` (l'utilisateur n'est pas encore connecté).
5. Stripe **test** seulement : `supabase secrets set STRIPE_SECRET_KEY=sk_test_…` et `STRIPE_WEBHOOK_SECRET=whsec_…`. Une clé live (préfixe autre que `sk_test_` / `rk_test_`) est refusée par le code.
6. Webhook Stripe (mode test), le même endpoint déjà créé : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/stripe-webhook`. Événements : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`. Ne pas créer un second endpoint.
7. Webhook RevenueCat : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/revenuecat-webhook` — le header `Authorization` vaut `REVENUECAT_WEBHOOK_AUTH`.
8. Ne pas coller un seul modèle Magic Link en production : ça figerait une langue. Déployer `send-email`, puis activer le hook (checklist §5b). Le `config.toml` local garde `otp-en.html` pour Mailpit et n'active pas le hook.

Le callback des fournisseurs Google, Facebook et Apple est `{SUPABASE_URL}/auth/v1/callback`, pas l'URL de l'app. En local : `http://127.0.0.1:54321/auth/v1/callback`. En production : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`.

## 5b. Checklist — une case par URL ou secret

Remplacer `https://preview.example.com` quand un hôte preview existe (**TODO(verify)**). Ne pas créer les comptes à la place de Brown. Ne pas lancer `supabase config push`. DNS et domaine personnalisé Pages : Brown seulement.

- [ ] Supabase → Authentication → URL Configuration → Site URL : `https://renoroute.app/app`
- [ ] Supabase → Redirect URLs : `http://127.0.0.1:8081/auth/callback`
- [ ] Supabase → Redirect URLs : `http://localhost:8081/auth/callback`
- [ ] Supabase → Redirect URLs : `http://127.0.0.1:8091/auth/callback`
- [ ] Supabase → Redirect URLs : `http://localhost:8091/auth/callback`
- [ ] Supabase → Redirect URLs : `https://renoroute.app/app/auth/callback`
- [ ] Supabase → Redirect URLs : `https://vernob.github.io/renoroute/app/auth/callback`
- [ ] Supabase → Redirect URLs : `https://preview.example.com/auth/callback`
- [ ] Supabase → Redirect URLs : `renoroute://auth/callback`
- [ ] Ne pas ajouter `https://renoroute.app/auth/callback` ni un joker sur `https://renoroute.app`.
- [ ] Google Cloud → Authorized redirect URI : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
- [ ] Google Cloud → Authorized redirect URI : `http://127.0.0.1:54321/auth/v1/callback`
- [ ] Google Cloud → Authorized JavaScript origin : `http://127.0.0.1:8081`
- [ ] Google Cloud → Authorized JavaScript origin : `http://localhost:8081`
- [ ] Google Cloud → Authorized JavaScript origin : `http://127.0.0.1:8091`
- [ ] Google Cloud → Authorized JavaScript origin : `http://localhost:8091`
- [ ] Google Cloud → Authorized JavaScript origin : `https://renoroute.app`
- [ ] Google Cloud → Authorized JavaScript origin : `https://preview.example.com`
- [ ] Google iOS et Android : schéma `renoroute://auth/callback` (pas de secret dans l'app)
- [ ] Meta → Valid OAuth Redirect URI : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
- [ ] Meta → Valid OAuth Redirect URI : `http://127.0.0.1:54321/auth/v1/callback`
- [ ] Meta → App Domain : `renoroute.app`
- [ ] Meta → App Domain : `preview.example.com`
- [ ] Meta → Site URL : `https://renoroute.app`
- [ ] TikTok Login Kit → Redirect URI : `renoroute://auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `http://127.0.0.1:8081/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `http://localhost:8081/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `http://127.0.0.1:8091/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `http://localhost:8091/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `https://renoroute.app/app/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `https://preview.example.com/auth/callback`
- [ ] TikTok Login Kit → Redirect URI : `https://vernob.github.io/renoroute/app/auth/callback`
- [ ] Apple Services ID → Return URL : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
- [ ] Apple Services ID → domaine : `renoroute.app`
- [ ] Stripe (mode test) → le webhook existant : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/stripe-webhook`. Événements : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`. Secret `STRIPE_WEBHOOK_SECRET` et clé test `STRIPE_SECRET_KEY` dans les secrets Supabase. Jamais de clé live. Pas de second endpoint.
- [ ] RevenueCat → webhook : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/revenuecat-webhook`. Header `Authorization` = `REVENUECAT_WEBHOOK_AUTH`.
- [ ] Déployer `send-email`, puis Supabase → Authentication → Hooks → Send Email → HTTPS : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/send-email`. Secret `SEND_EMAIL_HOOK_SECRET` (`v1,whsec_…`) dans les secrets Supabase. Ne pas activer ce hook en local.
- [ ] Secrets SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, et `SMTP_SENDER` ou repli `EMAIL_FROM` / `RESEND_FROM`) dans les secrets Supabase. Sans eux le hook répond `smtp_unconfigured`. SPF/DKIM restent à faire (M1-04).
- [ ] EAS et GitHub `github-pages` : `EXPO_PUBLIC_SUPABASE_URL` = `https://ujqqgsxpnwrqyqsosdnt.supabase.co`
- [ ] EAS et GitHub `github-pages` : `EXPO_PUBLIC_SUPABASE_ANON_KEY` = clé anon / publishable du même projet
- [ ] (Revue des stores, optionnel) Créer dans Supabase Auth un utilisateur courriel + mot de passe pour la revue, puis poser `EXPO_PUBLIC_REVIEW_EMAILS` (liste séparée par des virgules, ex. `play-review@renoroute.app`) dans EAS. Jamais de mot de passe dans git ni dans `EXPO_PUBLIC_*`. Vide = OTP pour tout le monde. L'app n'affiche le champ mot de passe que si le courriel saisi est dans cette liste.

**TODO(verify)** : TikTok peut refuser `http://` hors revue. Si c'est le cas, le web local reste sur l'OTP et les redirects https seulement.

## 6. Ce que Brown envoie à l'agent (aucune création de compte par l'agent)

- IDs publics Google (web + iOS), Facebook App ID, TikTok client key, Apple Services ID
- Confirmation que les secrets sont dans Supabase / EAS, pas dans git
- SHA-1 Android et compte Apple Developer

Jusqu'à ces valeurs, les boutons affichent le message « pas encore disponible » et les tests utilisent des mocks.
