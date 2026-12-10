-- 0020: the store-purchase claim function is lint-clean and still claims.
BEGIN;
SELECT plan(5);

SELECT ok(
  position('nullif' in lower(pg_get_functiondef('public.claim_store_purchase_intent(uuid,text,text,text)'::regprocedure))) > 0
    AND position('pg_catalog.nullif' in lower(pg_get_functiondef('public.claim_store_purchase_intent(uuid,text,text,text)'::regprocedure))) = 0,
  'claim_store_purchase_intent uses unqualified nullif (a SQL construct, not a pg_catalog function)'
);

SELECT ok(
  has_function_privilege('service_role', 'public.claim_store_purchase_intent(uuid,text,text,text)', 'execute'),
  'service_role keeps execute on the claim function'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.claim_store_purchase_intent(uuid,text,text,text)', 'execute'),
  'authenticated cannot call the claim function directly'
);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  '44444444-4444-4444-8444-444444444444',
  'authenticated', 'authenticated', 'claim@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

INSERT INTO public.homes (id, owner_id)
VALUES ('44444444-4444-4444-8444-444444444445', '44444444-4444-4444-8444-444444444444');

INSERT INTO public.assessments (id, home_id, owner_id, status, locale)
VALUES (
  '44444444-4444-4444-8444-444444444446',
  '44444444-4444-4444-8444-444444444445',
  '44444444-4444-4444-8444-444444444444',
  'draft',
  'fr'
);

INSERT INTO public.plans (
  id, assessment_id, home_id, owner_id, locale, content, rebate_snapshot, disclaimer_version
)
VALUES (
  '44444444-4444-4444-8444-444444444447',
  '44444444-4444-4444-8444-444444444446',
  '44444444-4444-4444-8444-444444444445',
  '44444444-4444-4444-8444-444444444444',
  'fr',
  '{}'::jsonb,
  '{}'::jsonb,
  'v1'
);

INSERT INTO public.store_purchase_intents (id, owner_id, plan_id, product_code, store_transaction_id)
VALUES
  (
    '44444444-4444-4444-8444-444444444448',
    '44444444-4444-4444-8444-444444444444',
    '44444444-4444-4444-8444-444444444447',
    'renoroute_plan_standard',
    'store-txn-1'
  ),
  (
    '44444444-4444-4444-8444-444444444449',
    '44444444-4444-4444-8444-444444444444',
    '44444444-4444-4444-8444-444444444447',
    'renoroute_plan_premium',
    'other-txn'
  );

-- A replayed store transaction returns the same plan, without consuming a second row.
SELECT is(
  public.claim_store_purchase_intent(
    '44444444-4444-4444-8444-444444444444',
    'renoroute_plan_standard',
    'evt-1',
    '  store-txn-1  '
  ),
  '44444444-4444-4444-8444-444444444447'::uuid,
  'a replayed store transaction still returns the same plan'
);

SELECT is(
  public.claim_store_purchase_intent(
    '44444444-4444-4444-8444-444444444444',
    'renoroute_plan_standard',
    'evt-2',
    '   '
  ),
  '44444444-4444-4444-8444-444444444447'::uuid,
  'a blank transaction claims the newest open intent for the product'
);

SELECT * FROM finish();
ROLLBACK;