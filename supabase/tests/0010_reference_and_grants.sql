-- Reviewed catalog is present. Trigger helpers are not Data API functions.
-- is_admin is executable by authenticated (row policies); not by anon.
BEGIN;
SELECT plan(10);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  '44444444-4444-4444-8444-444444444444',
  'authenticated', 'authenticated', 'grants-admin@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

UPDATE public.profiles
SET role = 'admin'
WHERE id = '44444444-4444-4444-8444-444444444444';

SELECT is(
  (
    SELECT count(*)::int
    FROM public.rebate_programs
    WHERE is_published
      AND slug IN (
        'nbp-total-home-energy-savings',
        'nbp-enhanced-energy-savings',
        'ca-national-heat-pump-rebate',
        'sje-heat-pump-rental-financing'
      )
  ),
  4,
  'the four programs Brown published are published'
);

SELECT ok(
  (
    SELECT status = 'closed' AND is_published = false
    FROM public.rebate_programs
    WHERE slug = 'ca-greener-homes-loan'
  ),
  'the closed Greener Homes Loan stays unpublished'
);

SELECT ok(
  (
    SELECT status = 'announced'
      AND is_published
      AND name_fr_is_translation = false
      AND summary_en LIKE '%early 2027%'
      AND summary_fr LIKE '%début de 2027%'
      AND last_verified_at = '2026-11-22'
    FROM public.rebate_programs
    WHERE slug = 'ca-national-heat-pump-rebate'
  ),
  'the National Heat Pump Rebate stays announced with the early-2027 portal copy'
);

SELECT is(
  (
    SELECT count(*)::int
    FROM public.energy_prices
    WHERE province = 'NB'
      AND is_published
      AND (price_cad IS NOT NULL OR source_url IS NOT NULL)
  ),
  0,
  'no unsourced New Brunswick energy price is published'
);

SELECT ok(
  (
    SELECT count(*)::int = 5
    FROM public.energy_prices
    WHERE province = 'NB'
      AND is_published = false
      AND price_cad IS NULL
      AND source_url IS NULL
  ),
  'five unpublished New Brunswick energy placeholders exist'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc AS proc
    JOIN pg_namespace AS nsp ON nsp.oid = proc.pronamespace
    WHERE nsp.nspname = 'public'
      AND proc.proname = 'set_updated_at'
      AND 'search_path=public' = ANY (proc.proconfig)
  ),
  'set_updated_at has a fixed search_path'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.audit_reference_change()', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.audit_reference_change()', 'execute')
  AND NOT has_function_privilege('anon', 'public.handle_new_user()', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'),
  'audit and signup triggers are not executable by anon or authenticated'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.is_admin()', 'execute')
  AND has_function_privilege('authenticated', 'public.is_admin()', 'execute'),
  'is_admin is executable by authenticated only, not by anon'
);

SET LOCAL role anon;
SELECT is(
  (
    SELECT count(*)::int
    FROM public.rebate_programs
    WHERE slug = 'nbp-total-home-energy-savings' AND is_published
  ),
  1,
  'anon can read a published New Brunswick program'
);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}',
  true
);
SELECT lives_ok(
  $$
    UPDATE public.rebate_programs
    SET internal_notes = internal_notes
    WHERE slug = 'nbp-total-home-energy-savings'
  $$,
  'an admin update still fires the audit trigger'
);

SELECT * FROM finish();
ROLLBACK;
