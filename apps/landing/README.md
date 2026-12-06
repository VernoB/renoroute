# RenoRoute — landing page de validation

Site statique (HTML/CSS/JS, aucune dépendance) qui reprend **le même design system que l'app mobile** (`docs/04-ui-ux.md` §5) : `tokens.css` est le miroir exact des tokens mobiles.

## Fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Page d’accueil générée depuis `src/index.template.html` (FR par défaut, bascule FR/EN en JS) — **ne pas éditer à la main** |
| `privacy.html`, `delete-account.html` | Pages juridiques bilingues EN/FR **éditées à la main** (texte légal, sans `noindex` / bannière brouillon) |
| `src/index.template.html` | Gabarit source de l’accueil |
| `i18n.js` | Chaînes FR + EN de l’accueil / CGU brouillon (même règle que l’app : aucune chaîne en dur sur ces pages) |
| `config.js` | **Seul point de configuration** : nom (miroir de `packages/shared/src/config/brand.ts`), courriel de contact, URL du site (`https://renoroute.app/`), prix testés, **endpoint du formulaire** |
| `tokens.css` | Design tokens (miroir de l'app) · `styles.css` composants |
| `app.js` | Langue, test de prix `?p=49` / `?p=99`, formulaire, accordéon FAQ (fonctionne sans GSAP) |
| `motion.js` + `assets/vendor/gsap.min.js`, `ScrollTrigger.min.js` | Animations GSAP 3.15 auto-hébergées (licence standard sans frais). Désactivées si « Réduire les animations ». Voir `docs/landing-design-notes.md` |
| `assets/logo.svg`, `favicon.svg`, `og-image.png` (+ `.b64` pour le déploiement) | Identité visuelle, Open Graph |
| `tools/render.mjs` | Mini build optionnel : `node tools/render.mjs` (régénère les HTML + vérifie la parité des clés FR/EN) |
| `tools/shoot.mjs`, `tools/og-image.html` | Captures Playwright + génération de l'image OG |
| `/.github/workflows/landing-pages.yml` | Déploiement GitHub Pages (Actions). `workflow_dispatch` relance sans modifier `apps/landing`. |

## Paramètres d'URL
`?lang=fr|en` · `?p=49|99` · `utm_source`, `utm_campaign`, `utm_content` (enregistrés avec l'inscription).

## Formulaire : comment il enregistre
`config.js → form.mode = 'auto'` choisit dans l'ordre :
1. **Supabase** (recommandé, gratuit) : le **même** projet que l'app (`ujqqgsxpnwrqyqsosdnt`). Renseigner `supabaseUrl` + `supabaseAnonKey` avec `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_ANON_KEY` (clé publique). Les inscriptions vont dans la table `waitlist` (`supabase/migrations/0002_waitlist.sql` : insertion seulement pour le public, lecture admin seulement, unicité du courriel, consentement obligatoire). Pas de seconde base.
2. **postUrl** : tout endpoint qui accepte un POST de formulaire.
3. **mailto** (repli) : si `contactEmail` est une vraie adresse, ouvre l'app courriel du visiteur, déjà rempli.
4. **none** : rien de configuré, la page dit clairement que les inscriptions ne sont pas encore ouvertes (**ne simule jamais un succès**).

Anti-spam : champ piège (honeypot) + contraintes BD. Ajouter Turnstile/hCaptcha via une Edge Function si du spam apparaît.

## Activer Supabase pour le formulaire
1. Utiliser le projet existant `ujqqgsxpnwrqyqsosdnt` (le même que l'app). Ne pas en créer un second. Si la table `waitlist` n'y est pas encore, appliquer les migrations du dépôt, dont `supabase/migrations/0002_waitlist.sql`.
2. Ne pas commiter la clé. Pour GitHub Pages, poser `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_ANON_KEY` dans l'environnement `github-pages` (Settings → Environments). Le workflow les écrit dans `_site/config.js` au déploiement. En local, les mêmes champs de `config.js` restent vides dans git.
3. Faire une inscription test, vérifier la ligne dans Table Editor → `waitlist`.

## Accessibilité
Lien d'évitement, focus visible, labels, erreurs annoncées (`aria-live`), cibles ≥ 44 px, contrastes des tokens AA, `prefers-reduced-motion`, statut jamais transmis par la couleur seule.
