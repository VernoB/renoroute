# App web Expo sur GitHub Pages (domaine `renoroute.app`)

Le workflow `.github/workflows/landing-pages.yml` publie la landing à la racine et l'export web sous `/app`. Aucun compte n'est créé par le code, et la production Supabase n'est pas modifiée : Brown ajoute les URL d'auth dans le tableau (voir plus bas).

Le domaine personnalisé et le DNS sont posés **par Brown** dans les réglages du dépôt GitHub Pages. Pas de fichier `CNAME` dans le dépôt : le déploiement passe par Actions (`upload-pages-artifact` / `deploy-pages`), pas par une branche `gh-pages`.

## Où la poser

URL publique : `https://renoroute.app/`. La landing reste à la racine. L'export web va dans un sous-dossier, pour ne pas écraser `index.html`.

URL de l'app : `https://renoroute.app/app/`

`experiments.baseUrl` doit valoir `/app`. Le job Pages pose `EXPO_WEB_BASE_URL=/app`. Il faut réexporter si cette valeur change.

Ce champ est lu seulement à l'export. `expo start --web` continue de servir `/` en local parce que `experiments.baseUrl` n'est posé que si `EXPO_WEB_BASE_URL` est défini (`apps/mobile/app.config.ts`).

Un rafraîchissement sur une route dynamique (`/plan/<id>`) n'a pas de fichier HTML. `apps/landing/404.html` est la page 404 du site. Si le chemin commence par `/app`, elle charge `/app/index.html` sans changer l'adresse. L'export copie aussi ce `index.html` vers `app/404.html` et ajoute `<base href="/app/">`. `.nojekyll` reste à la racine pour que GitHub Pages serve le dossier `_expo`.

L'ancien hôte projet `https://vernob.github.io/renoroute/` reste accepté dans l'allow-list d'auth pendant la bascule (`LEGACY_PAGES_APP_BASE_PATH`), mais le site public et les docs pointent vers `https://renoroute.app/`.

## Build, mêmes variables que l'app

Dans le job `build` de `.github/workflows/landing-pages.yml` (celui qui a déjà l'environnement `github-pages`), après la landing :

```bash
corepack pnpm --filter @renoroute/mobile exec expo export -p web --output-dir dist-web
```

Variables d'environnement du job. Les deux premières viennent de l'environnement `github-pages` (variables, pas des secrets commités). Le job les écrit aussi dans la landing. Il s'arrête si l'une est vide. Metro les inscrit dans le paquet au moment de l'export. Les injecter ensuite dans un `config.js`, comme pour la landing, ne change pas l'app.

- `EXPO_PUBLIC_SUPABASE_URL` = `vars.EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` = `vars.EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_APP_ENV` = `production` (écrit par le workflow, pas une variable à créer)
- `EXPO_PUBLIC_E2E` = `0`
- `EXPO_WEB_BASE_URL` = `/app`

Optionnelles, lues seulement si elles sont posées dans le même environnement : `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, `EXPO_PUBLIC_DEFAULT_LOCALE`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_FACEBOOK_APP_ID`, `EXPO_PUBLIC_TIKTOK_CLIENT_KEY`. Aucune clé RevenueCat. Aucun module natif n'est exigé pour l'export web.

Copier `apps/mobile/dist-web` vers `apps/landing/_site/app` avant `upload-pages-artifact`. Un seul artefact `github-pages`. Ne pas lancer un second upload dans le même run.

## Redirection Auth

`window.location.origin` sur le domaine personnalisé vaut `https://renoroute.app`. `redirectForPlatform('web', origin)` dans `packages/shared/src/auth/redirects.ts` ajoute `/app` pour cette origine et produit :

`https://renoroute.app/app/auth/callback`

`https://renoroute.app/auth/callback` reste refusé. Les origines localhost ne reçoivent pas ce préfixe. Stripe Checkout, pour la même origine, renvoie vers `https://renoroute.app/app/plan/payment-result`.

## Ce que Brown ajoute dans Supabase

Authentication → URL Configuration :

- Site URL : `https://renoroute.app/app`
- Redirect URLs, une ligne exacte : `https://renoroute.app/app/auth/callback`

Ne pas ajouter `https://renoroute.app/auth/callback`. Garder les URL localhost et `renoroute://auth/callback`. Pendant la bascule, l'URL legacy `https://vernob.github.io/renoroute/app/auth/callback` peut rester listée.

Les fournisseurs Google, Apple et Meta gardent le callback Supabase déjà documenté dans `docs/auth-setup.md` (`https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`). L'origine JavaScript Google pour ce site est `https://renoroute.app`. TikTok Login Kit reçoit l'URL de l'app, pas celle de Supabase : `https://renoroute.app/app/auth/callback`.

L'OTP courriel de l'app est un code à 6 chiffres (`verifyOtp`), pas un lien. La Site URL sert de repli si un modèle de courriel construit quand même une adresse.

Ne pas lancer `supabase config push`.
