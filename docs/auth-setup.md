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
4. Origines JavaScript web : `http://127.0.0.1:8081`, `http://localhost:8081`, `http://127.0.0.1:8091`, `http://localhost:8091`, `https://preview.example.com`, `https://example.com` (**TODO(verify)** pour les deux hôtes `example.com`).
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
2. Redirect : `renoroute://auth/callback`, plus les callbacks web listés en section 5b (`http://127.0.0.1:8081/auth/callback`, `http://localhost:8081/auth/callback`, `https://preview.example.com/auth/callback`, `https://example.com/auth/callback`).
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
   - Site URL (production, **TODO(verify)** tant que le domaine n'est pas acheté) : `https://example.com`
   - Redirect URLs, une ligne chacune :
     - `http://127.0.0.1:8081/auth/callback`
     - `http://localhost:8081/auth/callback`
     - `http://127.0.0.1:8091/auth/callback`
     - `http://localhost:8091/auth/callback`
     - `https://preview.example.com/auth/callback`
     - `https://example.com/auth/callback`
     - `renoroute://auth/callback`
3. Secrets Edge : `TIKTOK_CLIENT_SECRET` (et `TIKTOK_CLIENT_KEY` si différent de la valeur publique).
4. `tiktok-auth` a `verify_jwt = false` (l'utilisateur n'est pas encore connecté).
5. Stripe **test** seulement : `supabase secrets set STRIPE_SECRET_KEY=sk_test_…` et `STRIPE_WEBHOOK_SECRET=whsec_…`. Une clé live (préfixe autre que `sk_test_` / `rk_test_`) est refusée par le code.
6. Webhook Stripe (mode test) : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/stripe-webhook` — événements `checkout.session.completed` et `charge.refunded`.
7. Webhook RevenueCat : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/functions/v1/revenuecat-webhook` — le header `Authorization` vaut `REVENUECAT_WEBHOOK_AUTH`.
8. Authentication → Email Templates → Magic Link : coller le corps de `supabase/templates/email/otp-fr.html` ou `otp-en.html` selon la locale (le champ est `{{ .Token }}`). Le `config.toml` local pointe vers le fichier anglais seulement, pour Mailpit. Ne pas le pousser tel quel : il figerait l'anglais. Le hook d'envoi bilingue reste **TODO(verify)** (`docs/05-security.md`).

Le callback des fournisseurs Google, Facebook et Apple est `{SUPABASE_URL}/auth/v1/callback`, pas l'URL de l'app. En local : `http://127.0.0.1:54321/auth/v1/callback`. En production : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`.

## 5b. Ce que Brown colle dans chaque tableau de bord

Remplacer `https://preview.example.com` et `https://example.com` quand les domaines existent (**TODO(verify)**). Ne pas créer les comptes à la place de Brown.

### Supabase (Authentication → URL Configuration)

Même liste que le point 2 ci-dessus. Ne pas lancer `supabase config push` vers la production depuis l'agent : le fichier `supabase/config.toml` ne règle que le stack local.

### Google Cloud (client OAuth « Web application »)

- Authorized redirect URIs :
  - `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
  - `http://127.0.0.1:54321/auth/v1/callback`
- Authorized JavaScript origins :
  - `http://127.0.0.1:8081`
  - `http://localhost:8081`
  - `http://127.0.0.1:8091`
  - `http://localhost:8091`
  - `https://preview.example.com`
  - `https://example.com`
- Les clients iOS et Android gardent le schéma `renoroute://auth/callback` (section 1). Pas de secret dans l'app.

### Meta (Facebook Login → Settings)

- Valid OAuth Redirect URIs :
  - `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
  - `http://127.0.0.1:54321/auth/v1/callback`
- App Domains (quand le domaine existe) : `example.com` et `preview.example.com` (**TODO(verify)**).
- Site URL : `https://example.com` (**TODO(verify)**).

### TikTok Login Kit

Redirect URI, exactement (TikTok n'utilise pas le callback Supabase) :

- `renoroute://auth/callback`
- `http://127.0.0.1:8081/auth/callback`
- `http://localhost:8081/auth/callback`
- `http://127.0.0.1:8091/auth/callback`
- `http://localhost:8091/auth/callback`
- `https://preview.example.com/auth/callback`
- `https://example.com/auth/callback`

**TODO(verify)** : TikTok peut refuser `http://` hors revue. Si c'est le cas, le web local reste sur l'OTP et les redirects https seulement.

### Apple (Services ID, iOS ; pas de bouton Apple sur le web)

- Return URL : `https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`
- Domaines : `example.com` (**TODO(verify)**)

### Stripe (mode test, pas live)

- Developers → API keys : `sk_test_…` dans les secrets Supabase, jamais dans git ni dans `EXPO_PUBLIC_*`.
- Webhook endpoint ci-dessus. Ne pas coller de clé live.

### Variables publiques (EAS + environnement GitHub `github-pages`)

Les trois surfaces lisent les mêmes noms :

- `EXPO_PUBLIC_SUPABASE_URL` = `https://ujqqgsxpnwrqyqsosdnt.supabase.co` (local : `http://127.0.0.1:54321`)
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` = clé anon / publishable du même projet

## 6. Ce que Brown envoie à l'agent (aucune création de compte par l'agent)

- IDs publics Google (web + iOS), Facebook App ID, TikTok client key, Apple Services ID
- Confirmation que les secrets sont dans Supabase / EAS, pas dans git
- SHA-1 Android et compte Apple Developer

Jusqu'à ces valeurs, les boutons affichent le message « pas encore disponible » et les tests utilisent des mocks.
