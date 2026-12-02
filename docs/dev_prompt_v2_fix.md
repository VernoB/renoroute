# RenoRoute — fix prompt v2.1 for the developer (credits + studio + voice + 3D + sound)

Written 2026-12-02 (America/Blanc-Sablon) after a read-only review of the uncommitted work on `feat/credits-studio` (base `b49e72d`). `dev_prompt_v2.md` (including §11, Brown's addendum) is still the spec. This file lists only what is missing or wrong. Read both before you touch code.

## 0. Hard rules (unchanged, no exception)

1. Do **not** `git push`, commit, open a PR, deploy, or create any third-party account, API key, store product, webhook or purchase.
2. Production Supabase `ujqqgsxpnwrqyqsosdnt` is **read-only** for you: schema, row counts, function list. Do not apply migrations, write data, change settings or deploy functions there. Run DB tests on local Supabase (Docker is running on this PC; Docker Server 29.4.0 was reachable during the review) or on a throwaway Postgres.
3. Do not delete any file without asking Brown first. Exceptions: files you created in this task and build output.
4. Secrets only in env. `.env.example` lists names, never values. AI calls stay server-side.
5. Everything user-visible is FR-CA + EN-CA through i18next. Never hard-code a string.
6. The iOS/Android apps never mention or link to web checkout, Stripe, a website or a browser purchase. Product name: **RenoRoute** (no accent).
7. All new flags stay **off** by default. Pack prices stay 499 / 1299 CAD cents with `is_active=false`. Write no other price.
8. OpenRouter is mocked in every automated test.
9. Never claim a test passed that you did not run. Paste real output.

## 1. What the review verified as DONE (keep it)

- Migrations 0001→0018 apply cleanly in order on Postgres 17.12. Each file ran in its own transaction on a stubbed auth/storage schema.
- pgTAP: 12 files, 89/89 ok, including your `0011_credits_studio.sql` (25) and `0012_plan3d.sql` (5).
- The ledger behaves correctly in the reviewer's own scenarios:
  - `#variable_conflict use_column` and `out_balance`
  - no `pg_catalog.extract`
  - plan key `plan:<id>` with regrant restoring only what was clawed
  - partial then full Stripe refund, and replay ignored
  - `delta=0` rejected for non-revoke kinds
  - no expiry column
  - signup 2 / Standard 5 / Premium 15
  - packs 10 @ 499 and 30 @ 1299, `is_active=false`
  - floor check 355 / 1065
  - studio-renders and studio-audio have no authenticated INSERT policy
  - `authenticated` cannot update `plans` or call `credit_debit`
  - two real concurrent connections debiting the last credit: exactly 1 of 6 succeeded and the balance stayed at 0
- `models.ts` pins the six slugs correctly:
  - `POST /api/v1/images`, with `quality: high` only where supported
  - `user` = sha256(owner)
  - provider pins
  - STT sends `language`, with fallback only on 5xx/timeout
  - TTS uses `fr_marie_neutral` / `en_paul_neutral`
- Results on Brown's PC:
  - `typecheck` OK
  - `test:unit` OK: shared 251/251, mobile node 79/79, jest 26 suites / 101 tests
  - `test:deno` 107/107
  - `expo export --platform web` OK
- No-TODO ratchet: no new TODO in the feature scope. The baseline counts equal origin/main for the legacy files.
- No secrets in the diff. `.env.local` is gitignored.
- Atlantic-wide legal lines are implemented. Mark them "wording proposed — Brown to approve".

## 2. BLOCKERS — must be fixed

### B1. `pnpm lint` fails (9 eslint errors + 17 files not Prettier-formatted)
- `apps/mobile/src/features/account/account-screen.tsx:130` and `:159`: the literal arrays `['auto','fr','en']` and `['off','tone_1',…]` trip `i18next/no-literal-string`. Import the constants from shared (`GENERATION_SOUNDS`, plus a new exported `VOICE_LANGUAGES`) instead of inline literals.
- `packages/shared/src/studio/compose.ts:80`: `no-control-regex` (`\x00-\x1f`). Use a char-code filter or `/\p{Cc}/gu`.
- Run `corepack pnpm exec prettier --write` on every file you changed. Prettier flagged:
  - `apps/mobile/app-config.test.ts`
  - `app.config.ts`
  - `account-screen.tsx`
  - `free-preview-screen.test.tsx`
  - `review-screen.test.tsx`
  - `ai/models.ts`
  - `ai/models.test.ts`
  - `credits/schemas.test.ts`
  - `legal/processors.ts`
  - `plan3d/geometry.test.ts`
  - `plan3d/schema.ts`
  - `sound/generation-sound.ts`
  - `studio/compose.ts`
  - `studio/compose.test.ts`
  - `scripts/check-no-todo.ts`
- The two root files `dev_prompt_v2.md` and `prompt_google_ads_conversions.md` also fail Prettier. They must never be committed. Ask Brown whether to delete them or add them to `.git/info/exclude`. Do not delete them yourself.
- `pnpm lint` must exit 0.

### B2. Voice settings cannot be saved (RLS/grant bug in 0018)
`profiles` uses column-level UPDATE grants for `authenticated`. The current list is `consent_*`, `full_name`, `phone`, `postal_code_fsa`, `preferred_locale`, `province`. 0018 adds `voice_language` and `generation_sound` but grants only SELECT, so `update profiles set generation_sound='tone_3'` as the owner fails with `permission denied for table profiles`. The reviewer reproduced this.
- In `0018_plan3d.sql` (not yet applied anywhere shared, so edit in place), add `grant update (voice_language, generation_sound) on public.profiles to authenticated;`.
- Add a pgTAP test:
  - the owner can update both columns
  - an invalid value is rejected by the check
  - another user cannot update them

### B3. Settings UI is not wired
`AccountScreen` received the props `voiceLanguage`, `generationSound`, `onChangeVoiceLanguage`, `onChangeGenerationSound` and `onPreviewGenerationSound`, but no route passes them, so nothing shows in the app.
- Wire them in the account route.
- Read and write `profiles.voice_language` / `profiles.generation_sound` with an optimistic update.
- Add a local fallback with AsyncStorage/SecureStore when offline or signed out.
- Default `tone_1`.
- Each tone needs an accessible label and a preview button (preview each tone, not only the selected one).
- Add RNTL tests:
  - the setting persists
  - choosing Off hides the preview and plays nothing

### B4. Completion sound is not played anywhere (§11.5)
Only the WAV generator exists in shared.
- Build `apps/mobile/src/features/sound/`, as follows.
- **Native:** play the generated tone with `expo-audio`. Before playing, call `setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' })` so it is ambient: it respects the iOS silent switch and does not stop music.
- **Background:** when the app is backgrounded and notification permission is already granted, schedule a local notification.
  - Text: FR « Votre image est prête. » / EN "Your image is ready."
  - No content details.
  - Never ask for permission just for this.
  - Add `expo-notifications`, listed as a native change in the runbook.
- **Web:** play the tone with Web Audio (`AudioContext`), but only after a user gesture has unlocked audio. Unlock it on the Generate tap.
- **Trigger:** play when a studio image or a plan-3D restyle reaches `succeeded` (from polling, see B5). Play once per generation batch.
- **Tests:** Off plays nothing; native and web player mocked; the background notification path mocked; a notification is not scheduled when permission is not granted.

### B5. The studio client does not work end-to-end
In `apps/mobile/src/app/(app)/studio/index.tsx` and `features/studio/studio-screen.tsx`:
- **Pass the selected photo.** `photoId` is never sent. The server uses `session.photoIds[0]`, and the UI lets the user pick up to 3 photos. Make it a single-select and send `photoId`.
- **Let the user answer.** Questions are only displayed: there is no option chip, no free-text answer, and no `answer` call. Render the stored options plus free text (≤140 chars) and submit through the existing server `answer` action before `generate`.
- **Poll.** `generate` returns `202 accepted` with pending images, but the client never polls. Poll `get` every 3 s with backoff (cap about 3 min, stop on unmount) until every image is `succeeded`, `refunded` or `failed`. Update the balance.
- **Show the images.** No `<Image>` is ever rendered from `signedUrl`. Render each one with the inspiration caption on every image, and make "Select" actually save `selected_image_id`.
- **Make retries idempotent.** `clientRequestId` is `Date.now()` at call time. Generate it once per user action and reuse it on retry.
- **Surface error reasons.** Use the shared `readFunctionError` (it exists but is not used by any mobile client) in the studio, credits and transcribe clients, so that 400/401 reasons reach the UI. Unit-test it in the clients.
- **Remove the voice stub.** `voiceEnabled={false}` is hard-coded in the route: this is exactly the stub v2 §5 forbids. Read `EXPO_PUBLIC_VOICE_ENABLED` and AI consent.

### B6. Dictation does not exist on the client (§5.1)
There is no `use-dictation.ts`, `dictation-button.tsx` or `web-recorder.ts`. `app/(app)/review.tsx` still calls `transcribe-voice-note` without uploading audio (`transcribeNote`, line 83). Build exactly what §5.1 says:
- **Native:** `expo-audio`.
  - Request permission.
  - Before recording: `setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })`.
  - Speech preset: 16 kHz mono 32 kbps, `.m4a`, with a 22050 Hz fallback.
  - After recording: `allowsRecording: false`.
- **Web:** `MediaRecorder`. Feature-detect it and pick the first supported mime type. Measure the duration yourself. Hide the mic when it is unsupported or the context is insecure.
- **Upload** to `voice-notes/{uid}/{uuid}.{ext}` (content type without `;codecs=`). Then call `transcribe-voice-note` with `{ storagePath, locale, durationSeconds, deleteAfterTranscribe: true }`.
- **Language:** `locale` = `resolveVoiceLanguage(profile.voice_language, appLocale)`.
- **Transcript:** append it to the edited field and never auto-submit.
- **States:** `idle → asking_permission → recording → uploading → transcribing → done | error | denied | too_long | too_short`.
- **Limits:** a 120 s countdown, and audio under 1 s is rejected locally.
- **Permissions:** show the rationale sheet before the first system prompt. In the denied state, offer `Linking.openSettings()`.
- **Where it is used:** the studio brief, each studio free-text answer, the `review` notes (delete the dead `transcribeNote`), and the plan-item note. Use one shared component.
- **Tests:** jest + RNTL with `expo-audio` and `MediaRecorder` mocked, covering the state machine, the denied path, the rationale sheet, and FR **and** EN locale sent to the server.
- **iOS permission strings:** `apps/mobile/locales/{fr,en}.json` must use the exact §5.1.7 wording. The current text differs: "needs the microphone to dictate a renovation note…".

### B7. Voice replies (TTS) have no client (§5.2 + §11.1)
- Build `ReadAloudButton` on each question card, plus an "auto-read questions" toggle (local, default off).
- Call the `speak` action. Play the signed URL with `expo-audio` `useAudioPlayer` on native and `<audio>` on web. Show the "Voix générée par IA / AI-generated voice" label.
- On any failure, fall back to `expo-speech` with `fr-CA`/`en-CA`, then `fr-FR`/`en-US`.
- Stop playback on unmount and before recording starts.
- **Language:** the voice language must match the text being read. Today the questions are generated in the session locale, but `speak` takes `body.locale` from the client, so an English voice can read French text. Either generate the questions in `resolveVoiceLanguage(...)` at `start` and have `speak` use the session's locale server-side, or reject a mismatch. Test both FR and EN.
- **Server:**
  - Implement `AI_TTS_DAILY_BUDGET_USD` (default 1). Today it exists only in `.env.example`.
  - Compute the cost from characters at $13/1M when `usage.cost` is absent. Record it in `audit_log` metadata.
  - Fall back to `voxtral-mini-tts-2603` on timeout as well, not only on `http_error` (`_shared/ai-client.ts:545`).
- **Deno tests:** TTS cache hit and miss, the daily limit, the budget, the fallback, and EN and FR voices.

### B8. Parametric 3D viewer is missing (§6.4)
Only the pure geometry/schema in `packages/shared/src/plan3d/` exists. `apps/mobile/package.json` has no `three`, `@react-three/fiber` or `expo-gl`, and there is no `apps/mobile/src/features/plan3d/`.
- **Add the dependencies** with exact pins and update `pnpm-lock.yaml` with `corepack pnpm install`:
  - `three` (the version accepted by `@react-three/fiber@9.8.2`)
  - `@react-three/fiber@^9.8.2`
  - `expo-gl@~58.0.4`
  - Do **not** add drei.
- **Build the viewer:**
  - An R3F canvas on web and the R3F native entry on iOS/Android.
  - Load it through `loadOptionalModule`.
  - A gesture orbit/zoom.
  - One ambient and one directional light.
  - Materials from `room_plans.materials`.
- **Accessible 2-D floor plan:** always available and used as the fallback.
- **Dimension form:** cm ⇄ ft/in.
- **Quantities:** show them with "Estimation de surface, pas une soumission / Area estimate, not a quote", with no prices.
- **Persistence:** save and load `room_plans` (RLS owner).
- **Export:** a PNG snapshot and a PDF via `expo-print`.
- **Entry point:** "Voir en 3D / View in 3D" from the room-design screen, only when `EXPO_PUBLIC_PLAN3D_ENABLED=1`.
- **Runbook:** a new EAS build is needed.
- **Tests:** the flag off hides every entry, and the 2-D fallback renders without the native module.

### B9. `plan3d_restyle` server action is unsafe and loses the image
In `supabase/functions/studio/index.ts` around lines 511–560:
- **Ownership:** `planId` is never checked. Verify `room_plans.id = planId and owner_id = caller`, otherwise return `forbidden`.
- **Snapshot size:** not checked. Reject anything over 1.5 MB or with a long edge over 2048 (`photo_too_large`).
- **Lost image:** the rendered image is never uploaded (no `store.upload`, so `storage_path` stays null). The user pays 1 credit and gets nothing. Upload it to `studio-renders/{owner}/plan3d/{planId}/{imageId}.jpg` and return a signed URL.
- **Wrong session lookup:** `getSession(ownerId, planId)` treats a plan id as a session id. Return a dedicated view instead.
- **Missing guards:** apply the same rate limits, pending cap, daily budget and consent check as `generate`, and the same async + polling pattern.
- **Deno tests:** another user's plan is forbidden, debit then success, refund on failure, an oversized snapshot is rejected, and the budget is enforced.

### B10. Late-success detection is inert (S7)
`studio/live.ts:231-245`: `mark()` runs `.update(...)` without `.select('id')`, so `data` is always null. `mark(succeeded)` therefore always returns false and logs `late_success` on every success.
- Add `.select('id')` and return `rows.length > 0`.
- On a real late success (0 rows), remove the uploaded object from `studio-renders`.
- **Deno test:** the reconciler refunds first, then the job finishes. Assert that there is no charge, the file is removed and `late_success` is logged once.
- **Upload order:** upload only after re-checking `status='pending'`, or accept the order above.

### B11. STT daily budget is not a daily budget
`transcribe-voice-note/index.ts:86-103` compares **one call's** cost with `AI_STT_DAILY_BUDGET_USD`. Sum today's STT spend instead: add `kind` to `audit_log` metadata, plus a SQL function or the existing spend function extended with `p_kind='stt'`. Refuse with `temporarily_unavailable` *before* calling the model. Also store `usage.seconds` and `usage.cost` in `audit_log`. Add a Deno test.

## 3. Missing tests and docs (required by v2 §8/§10)

- **pgTAP:**
  - B2 profile grants
  - `room_plans` 20-per-owner limit
  - `room_plans` cross-user isolation for insert, update and delete, not only select
  - studio-audio bucket: the owner can read, nobody authenticated can upload
  - a new `0013_studio_audio.sql` as §8.5 requires
  - a `credit_transactions` delta=0 row rejected for a non-revoke kind
  - the two-connection race as a committed test (the reviewer ran it by hand)
  - `reconcile_stuck_generations` with a concurrent refund (refund once)
- **Deno:**
  - parallel generation (two images start before either finishes)
  - the async 202 + `get` polling path
  - S2 photo not in the session's home gives `forbidden`
  - S3 invalid answers give `invalid`
  - S10 budget with more than 1000 rows (use the SQL function)
  - S11 missing `usage.cost` falls back to the estimate
  - image fallback only on 5xx/timeout. Today `generateImage` also falls back on any 4xx (`model_unavailable`) and on an empty payload (`_shared/ai-client.ts:333-345`). Restrict it to `http_error`/`timeout`.
  - no fallback on 402/403
  - transcribe with the pinned primary, fallback and `language` for FR and EN
  - RevenueCat `revoke_unmatched` returns 200
  - RevenueCat SANDBOX ignored when only PRODUCTION is allowed
  - Stripe `charge.dispute.closed` not-won gives no regrant
- **Playwright** (`pnpm test:web`, flags on in the test env only): studio flow with a mocked model and a fake mic (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`), credits balance poll, 3D route gating. Run it and paste the result.
- **`docs/06-ai-pipeline.md`:** add "3D plan — what we did not build and why" with the §6.1 table, links and date. State that voice is turn-based, not realtime.
- **`database.types.ts`:** regenerate it with `corepack pnpm db:types` after `supabase start` + `supabase db reset` (Docker is up), then confirm `git diff --exit-code` on that file is clean.
- **No-TODO script:** `scripts/check-no-todo.ts` must skip gitignored build output (`dist-web`, `.expo`, `web-build`). The baseline currently lists `apps/mobile/dist-web/_expo/static/js/web/__common-<hash>.js` (16), which changes on every export. Remove that entry and do not raise any other count.

## 4. Numbering

No other `0016` exists on any local or remote branch, so there is no conflict. The refund relock for plans is already handled by `_shared/payment-event.ts` ("a refund relocks the plan" test). If a later fix needs SQL, number it `0019`. Keep editing 0016–0018 **in place** because they have not been applied anywhere shared.

## 5. Report back (same format as v2 §11)

- Per item B1–B11 and §3: done or not done, with file:line.
- Real output of `pnpm lint`, `typecheck`, `test:unit`, `test:deno`, `test:web`, `supabase db reset`, `supabase db lint --local --fail-on error` and `supabase test db`.
- `git status` and `git diff --stat`.
- Confirm all of these: no push, no commit, no deploy, no prod write or migration, no account, no purchase, no deletion without asking, flags off, prices only 499/1299 with `is_active=false`.
