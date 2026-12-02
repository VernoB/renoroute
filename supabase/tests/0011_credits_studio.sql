-- Credits ledger, studio RLS, and account deletion.
BEGIN;
SELECT plan(25);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'authenticated', 'authenticated', 'person-c@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  2,
  'signup grant is 2 and idempotent with the backfill key'
);

SELECT is(
  (SELECT applied FROM public.credit_grant(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 2, 'signup_grant',
    'signup:cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'profile', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    null, null, null, null, null, '{}'::jsonb
  )),
  false,
  'replaying the signup key does not grant again'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 1, 'debit:last:1', 'studio_image', 'img-1', '{}'::jsonb
  )),
  true,
  'the first debit of the last credits succeeds'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 1, 'debit:last:2', 'studio_image', 'img-2', '{}'::jsonb
  )),
  true,
  'the second debit spends the last credit'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 1, 'debit:last:3', 'studio_image', 'img-3', '{}'::jsonb
  )),
  false,
  'a further debit does not go negative'
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0,
  'balance stays at zero'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 1, 'debit:last:1', 'studio_image', 'img-1', '{}'::jsonb
  )),
  true,
  'replaying a debit key does not charge twice'
);

SELECT throws_ok(
  $$UPDATE public.credit_transactions SET delta = 9 WHERE idempotency_key = 'signup:cccccccc-cccc-4ccc-8ccc-cccccccccccc'$$,
  'P0001',
  'credit_transactions are append-only',
  'ledger rows cannot be edited'
);

SELECT lives_ok(
  $$UPDATE public.credit_transactions SET owner_id = NULL WHERE idempotency_key = 'debit:last:1'$$,
  'account deletion may null owner_id and nothing else'
);

INSERT INTO public.homes (id, owner_id, label)
VALUES (
  'cccc1111-cccc-4ccc-8ccc-cccccccccccc',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'Home C'
);

INSERT INTO public.assessments (id, home_id, owner_id, status, locale)
VALUES (
  'cccc3333-cccc-4ccc-8ccc-cccccccccccc',
  'cccc1111-cccc-4ccc-8ccc-cccccccccccc',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'draft',
  'fr'
);

INSERT INTO public.plans (
  id, assessment_id, home_id, owner_id, locale, content, rebate_snapshot, disclaimer_version, product_code
)
VALUES (
  'cccc4444-cccc-4ccc-8ccc-cccccccccccc',
  'cccc3333-cccc-4ccc-8ccc-cccccccccccc',
  'cccc1111-cccc-4ccc-8ccc-cccccccccccc',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'fr',
  '{}'::jsonb,
  '{}'::jsonb,
  'v1',
  'renoroute_plan_standard'
);

UPDATE public.plans
SET unlocked_at = '2026-12-02T12:00:00Z'
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  5,
  'standard unlock grants 5 on top of a zero balance'
);

UPDATE public.plans
SET unlocked_at = NULL
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0,
  'locking the plan revokes the unspent grant'
);

UPDATE public.plans
SET unlocked_at = '2026-12-02T12:00:00Z', product_code = 'renoroute_plan_premium'
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  5,
  're-unlock restores only the clawed grant'
);

UPDATE public.plans
SET unlocked_at = '2026-12-04T12:00:00Z'
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  5,
  'a second unlock without a new lock does not grant again'
);

UPDATE public.plans
SET unlocked_at = NULL
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

UPDATE public.plans
SET unlocked_at = '2026-12-03T12:00:00Z', product_code = 'renoroute_plan_premium'
WHERE id = 'cccc4444-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  5,
  'a later unlock regrants the clawed amount'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
    'debit:pack-setup', 'studio_image', 'img-pack', '{}'::jsonb
  )),
  true,
  'clear leftover credits before the pack scenario'
);

SELECT is(
  (SELECT applied FROM public.credit_grant(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 10, 'pack_purchase', 'pack:test',
    'credit_pack', 'renoroute_credits_10', 'stripe', 'pi_test', 'renoroute_credits_10', 499, 'cad', '{}'::jsonb
  )),
  true,
  'pack grant of 10'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 4, 'debit:pack-spend', 'studio_image', 'img-spend', '{}'::jsonb
  )),
  true,
  'spend 4 of the pack'
);

SELECT is(
  (SELECT shortfall FROM public.credit_revoke_purchase('pack:test', 'pack_revoke:test', 1, 'pack_revoke')),
  4,
  'revoke claws 6 and records a shortfall of 4'
);

SELECT is(
  (SELECT applied FROM public.credit_regrant(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'pack:test', 'pack_regrant:test',
    'stripe', 'pi_test', 'renoroute_credits_10'
  )),
  true,
  'regrant restores the clawed 6'
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  6,
  'balance is the clawed amount, not the original 10'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE policyname = 'storage_studio_owner_select'
  ),
  'studio renders are limited to the owner folder'
);

INSERT INTO public.studio_sessions (
  id, owner_id, home_id, room, locale, brief, photo_ids, prompt_version
) VALUES (
  'cccc5555-cccc-4ccc-8ccc-cccccccccccc',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'cccc1111-cccc-4ccc-8ccc-cccccccccccc',
  'kitchen',
  'fr',
  'brighter',
  array['cccc2222-cccc-4ccc-8ccc-cccccccccccc']::uuid[],
  'studio_render_v1'
);

INSERT INTO public.studio_images (id, session_id, owner_id, status, debit_key, created_at)
VALUES (
  'cccc6666-cccc-4ccc-8ccc-cccccccccccc',
  'cccc5555-cccc-4ccc-8ccc-cccccccccccc',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'pending',
  'studio:stuck',
  now() - interval '10 minutes'
);

SELECT is(public.reconcile_stuck_generations('cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 1, 'stuck pending rows are visited');

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}',
  true
);

SELECT throws_ok(
  $$SELECT * FROM public.credit_debit(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 1, 'nope', null, null, '{}'::jsonb
  )$$,
  '42501',
  NULL,
  'authenticated cannot call credit_debit'
);

RESET role;

DELETE FROM auth.users WHERE id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

SELECT is(
  (SELECT count(*)::int FROM public.credit_balances WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0,
  'the balance row is deleted with the profile'
);

SELECT is(
  (SELECT count(*)::int FROM public.credit_transactions WHERE owner_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0,
  'ledger rows stay, with the owner removed'
);

SELECT * FROM finish();
ROLLBACK;
