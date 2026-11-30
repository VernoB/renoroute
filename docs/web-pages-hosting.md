# App web Expo sur le même GitHub Pages

Proposition seulement. Rien n'est déployé, aucun compte n'est créé, et la production Supabase n'est pas modifiée.

## Où la poser

Le site public est un site de projet : `https://vernob.github.io/renoroute/`. La landing reste à la racine. L'export web va dans un sous-dossier, pour ne pas écraser `index.html`.

URL prévue : `https://vernob.github.io/renoroute/app/`

`experiments.baseUrl` doit donc valoir `/renoroute/app`, pas `/app`. Sans le nom du dépôt, les fichiers JS cherchent `/app/...` à la racine du domaine `vernob.github.io` et répondent 404.

Ce champ est lu seulement à l'export. `expo start --web` continue de servir `/` en local. Ne pas l'écrire en dur dans `apps/mobile/app.config.ts` pour tous les builds : le job Pages le pose le temps de l'export, par exemple `EXPO_WEB_BASE_URL=/renoroute/app`, et `experiments.baseUrl` le reprend. Il faut réexporter si cette valeur change.

## Build, mêmes variables que l'app

Dans le job `build` de `.github/workflows/landing-pages.yml` (celui qui a déjà l'environnement `github-pages`), après la landing :

```bash
corepack pnpm --filter @renoroute/mobile exec expo export -p web --output-dir dist-web
```

Variables d'environnement du job, les mêmes que la landing :

- `EXPO_PUBLIC_SUPABASE_URL` = `vars.EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` = `vars.EXPO_PUBLIC_SUPABASE_ANON_KEY`

Le job doit s'arrêter si l'une des deux est vide. Metro les inscrit dans le paquet au moment de l'export. Les injecter ensuite dans un `config.js`, comme pour la landing, ne change pas l'app.

Copier `apps/mobile/dist-web` vers `apps/landing/_site/app` avant `upload-pages-artifact`. Un seul artefact `github-pages`. Ne pas lancer un second upload dans le même run.

Ne pas lancer cet export tant que la redirection ci-dessous n'est pas corrigée dans le code : l'app enverrait une URL que sa propre liste refuse.

## Redirection Auth

Aujourd'hui `redirectForPlatform('web', origin)` dans `packages/shared/src/auth/redirects.ts` colle `/auth/callback` sur l'origine seule. Sur Pages, `window.location.origin` vaut `https://vernob.github.io`. L'app demanderait donc `https://vernob.github.io/auth/callback`, qui n'est pas l'application. `isAllowedAuthRedirect` n'accepte d'ailleurs qu'un chemin exactement égal à `/auth/callback`, donc `https://vernob.github.io/renoroute/app/auth/callback` est refusé par le client.

Avant de publier l'app, la liste doit accepter le préfixe `/renoroute/app` et produire :

`https://vernob.github.io/renoroute/app/auth/callback`

## Ce que Brown ajoute dans Supabase

Authentication → URL Configuration → Redirect URLs, une ligne exacte :

- `https://vernob.github.io/renoroute/app/auth/callback`

Ne pas ajouter `https://vernob.github.io/auth/callback`. Ne pas élargir l'origine `https://vernob.github.io` : elle couvrirait n'importe quel dépôt de ce compte.

La Site URL peut rester telle quelle jusqu'à un domaine propre. Les fournisseurs Google, Apple et Meta gardent le callback Supabase déjà documenté dans `docs/auth-setup.md` (`https://ujqqgsxpnwrqyqsosdnt.supabase.co/auth/v1/callback`). TikTok Login Kit reçoit l'URL de l'app, pas celle de Supabase : ajouter la même URL Pages à TikTok seulement quand la connexion TikTok web doit marcher sur ce site.

Ne pas lancer `supabase config push`.
