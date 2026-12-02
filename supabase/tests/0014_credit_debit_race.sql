-- Two-connection race companion (pgTAP).
-- The live two-client race runs in packages/shared/src/credits/debit-race.test.ts
-- because dblink_connect is blocked for the non-superuser `postgres` role that
-- executes supabase test db. This file locks in the FOR UPDATE contract and the
-- last-credit sequential outcome that the race relies on.
BEGIN;
SELECT plan(4);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  'authenticated', 'authenticated', 'person-f@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

SELECT ok FROM public.credit_debit(
  'ffffffff-ffff-4fff-8fff-ffffffffffff', 1, 'race:setup:1', 'studio_image', 'setup-1', '{}'::jsonb
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'ffffffff-ffff-4fff-8fff-ffffffffffff'),
  1,
  'race fixture starts with one credit'
);

SELECT ok(
  position('for update' in lower(pg_get_functiondef('public.credit_debit(uuid,integer,text,text,text,jsonb)'::regprocedure))) > 0,
  'credit_debit locks the balance row with FOR UPDATE'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'ffffffff-ffff-4fff-8fff-ffffffffffff', 1, 'race:last', 'studio_image', 'race-last', '{}'::jsonb
  )),
  true,
  'the last credit debit succeeds'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'ffffffff-ffff-4fff-8fff-ffffffffffff', 1, 'race:over', 'studio_image', 'race-over', '{}'::jsonb
  )),
  false,
  'a further debit does not go negative'
);

DELETE FROM auth.users WHERE id = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

SELECT * FROM finish();
ROLLBACK;
