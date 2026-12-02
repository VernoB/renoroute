# Crédits — runbook (ne pas exécuter depuis l'agent)

Les migrations `0016_credits.sql`, `0017_studio.sql` et `0018_plan3d.sql` sont dans le dépôt et **ne sont pas appliquées en production**. Brown les applique après revue. Ne pas pousser, déployer, ni écrire dans le projet `ujqqgsxpnwrqyqsosdnt`.

## Prix décidés

Brown a fixé les prix le 2026-12-02. Ils restent `is_active = false` jusqu'à ce qu'il active les produits.

| Produit | Crédits | Prix CAD | `amount_cents` | Plancher avec allocation de séance |
|---|---|---|---|---|
| `renoroute_credits_10` | 10 | 4,99 | 499 | 3,55 |
| `renoroute_credits_30` | 30 | 12,99 | 1299 | 10,65 |

Le plancher vient de `(0,0705 USD × 3 × 1,4265) × crédits / 0,85`, taux de la Banque du Canada du 2026-12-01. Les prix des magasins sont saisis par Brown aux mêmes montants. L'app affiche le `priceString` du magasin.

Activation, après les produits de magasin. Ne pas lancer tant que Brown ne l'a pas demandé :

```sql
\set pack_10_cents 499
\set pack_30_cents 1299
update public.credit_products
set amount_cents = :pack_10_cents, is_active = true
where product_code = 'renoroute_credits_10';
update public.credit_products
set amount_cents = :pack_30_cents, is_active = true
where product_code = 'renoroute_credits_30';
```

Un paquet actif sous le plancher (`credit_pack_floor_cents`) est refusé par la base. Coût réel des crédits offerts, pire cas : inscription 2 crédits ≤ 0,18 CAD ; plan Standard 5 crédits ≤ 0,46 CAD ; plan Premium 15 crédits ≤ 1,38 CAD. Aucun prix de plan n'est fixé ici.

## Grand livre fongible

Une révocation retire du solde commun. Elle peut consommer des crédits venus de l'inscription ou d'un autre paquet. Le grand livre ne suit pas les lots.

## Modèles

- Image : `openai/gpt-image-2.5-sunburst`, repli `microsoft/mai-image-2.7` seulement après un 5xx, un 502 ou un délai. Pas de repli sur 402 ou 403.
- Transcription : `mistralai/voxtral-small-transcribe-3-0`, repli `openai/gpt-transcribe`.
- Voix : `mistralai/voxtral-mini-tts-3-0`, repli `mistralai/voxtral-mini-tts-2603`, puis `expo-speech` sur l'appareil. Français `fr_marie_neutral`, anglais `en_paul_neutral`.
- Limite murale Edge Functions lue le 2026-12-02 sur https://supabase.com/docs/guides/functions/limits : 150 s (plan gratuit) ou 400 s (plans payants). Le délai image est 120 s. Le rapprochement rembourse une image encore `pending` après 6 minutes.

## Drapeaux (tous fermés)

`CREDITS_ENABLED`, `STUDIO_ENABLED`, `STUDIO_TTS_ENABLED`, `PLAN3D_RESTYLE_ENABLED`, `EXPO_PUBLIC_STUDIO_ENABLED`, `EXPO_PUBLIC_CONFIGURATOR_ENABLED`, `EXPO_PUBLIC_VOICE_ENABLED`, `EXPO_PUBLIC_PLAN3D_ENABLED`.

`REVENUECAT_ALLOWED_ENVIRONMENTS` doit valoir `PRODUCTION` en production. `SANDBOX` accorderait de vrais crédits.

Le solde est fongible. `expo-gl` et `expo-notifications` exigent un nouveau binaire EAS, pas une mise à jour OTA.

## Son de fin de génération

Quatre tons courts sont synthétisés dans `packages/shared/src/sound/generation-sound.ts` (sinusoïde originale, aucun enregistrement tiers). Ils sont dédiés au domaine public (CC0 1.0). Le réglage par défaut est `tone_1`. `off` ne joue rien. Le choix est stocké dans `profiles.generation_sound`.

## Done by Brown

1. Add OpenRouter credit (the existing account; 5.5 % fee) and, in the OpenRouter dashboard, make sure the key's spending cap allows the new models. If OpenRouter returns an error asking for OpenAI organisation verification for the pinned image model, tell the developer — the fallback (`microsoft/mai-image-2.7`) works meanwhile.
2. Apple Developer: create the two **consumable** in-app purchases `renoroute_credits_10` and `renoroute_credits_30`, set their prices, and **enrol in the App Store Small Business Program**. Google Play Console: create the two one-time products with the same ids and make sure the 15 % service-fee tier applies.
3. RevenueCat: add both products and an offering, set `REVENUECAT_WEBHOOK_AUTH`, and set `REVENUECAT_ALLOWED_ENVIRONMENTS=PRODUCTION` in production.
4. Decide the final prices (floors in §9) and run the runbook SQL (`amount_cents`, `is_active`) after applying 0016+ to production.
5. Apply migrations 0016, 0017, 0018 (and any later) to production, set the new function secrets/vars, deploy the changed functions, then switch the flags on one at a time (`CREDITS_ENABLED`, `STUDIO_ENABLED`, voice, TTS, plan 3D).
6. Run a new **EAS build** (the 3D viewer adds a native module `expo-gl`; updated iOS permission strings also ship only with a new binary).
7. Docker Desktop must be running on the developer PC for the pgTAP run (no account needed).
8. Approve the Atlantic-wide FR/EN wording in §7.3 (it is implemented as proposed).
9. Older items only Brown can resolve (domain, `legalEntity`, support mailbox, final bundle ids, official rebate URLs, Sentry/PostHog regions): they are frozen by the ratchet and not part of this work.
10. Stripe stays in **test mode**; going live is a separate explicit decision.

Pays encore ouverts dans la liste des sous-traitants : TikTok, et Sentry tant que `SENTRY_DSN` n'a pas d'hôte. Les afficher avec « pays à confirmer ».
