-- Room plans, profile voice/sound grants, credit floor, and private studio storage.
BEGIN;
SELECT plan(21);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'authenticated', 'authenticated', 'person-d@example.com', '',
    now(), '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'authenticated', 'authenticated', 'person-e@example.com', '',
    now(), '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', '', '', ''
  );

INSERT INTO public.room_plans (id, owner_id, dimensions)
VALUES (
  'dddd1111-dddd-4ddd-8ddd-dddddddddddd',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  '{"lengthCm":400,"widthCm":300,"heightCm":240}'::jsonb
);

SELECT throws_ok(
  $$INSERT INTO public.room_plans (owner_id, dimensions)
    VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '{"lengthCm":10,"widthCm":300,"heightCm":240}'::jsonb)$$,
  '23514',
  NULL,
  'a room shorter than 150 cm is rejected'
);

SELECT throws_ok(
  $$UPDATE public.credit_products
    SET is_active = true, amount_cents = 100
    WHERE product_code = 'renoroute_credits_10'$$,
  '23514',
  NULL,
  'an active pack below the floor is rejected'
);

SELECT lives_ok(
  $$UPDATE public.credit_products
    SET is_active = true, amount_cents = 499
    WHERE product_code = 'renoroute_credits_10'$$,
  'the decided 499 cent price clears the floor'
);

UPDATE public.credit_products
SET is_active = false
WHERE product_code = 'renoroute_credits_10';

-- Owner can update voice_language and generation_sound.
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}',
  true
);

SELECT lives_ok(
  $$UPDATE public.profiles
    SET voice_language = 'fr', generation_sound = 'tone_3'
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  'owner can update voice_language and generation_sound'
);

SELECT is(
  (SELECT generation_sound FROM public.profiles WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  'tone_3',
  'generation_sound persisted for the owner'
);

SELECT throws_ok(
  $$UPDATE public.profiles
    SET generation_sound = 'tone_9'
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  '23514',
  NULL,
  'invalid generation_sound is rejected by the check'
);

SELECT throws_ok(
  $$UPDATE public.profiles
    SET voice_language = 'es'
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  '23514',
  NULL,
  'invalid voice_language is rejected by the check'
);

-- Another user cannot update owner preferences or mutate the room plan.
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated"}',
  true
);

SELECT is(
  (SELECT count(*)::int FROM public.room_plans WHERE id = 'dddd1111-dddd-4ddd-8ddd-dddddddddddd'),
  0,
  'another person cannot read the room plan'
);

SELECT is(
  (SELECT count(*)::int FROM public.profiles
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
      AND generation_sound = 'tone_9'),
  0,
  'another person cannot see a forged preference row'
);

SELECT lives_ok(
  $$UPDATE public.profiles
    SET generation_sound = 'tone_4'
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  'cross-user update is a no-op under RLS (0 rows)'
);

SELECT is(
  (
    SELECT generation_sound FROM public.profiles
    WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  NULL,
  'cross-user cannot read the other profile preference'
);

RESET role;
SELECT is(
  (SELECT generation_sound FROM public.profiles WHERE id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  'tone_3',
  'owner preference unchanged after cross-user update attempt'
);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated"}',
  true
);

SELECT throws_ok(
  $$INSERT INTO public.room_plans (owner_id, dimensions)
    VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '{"lengthCm":400,"widthCm":300,"heightCm":240}'::jsonb)$$,
  '42501',
  NULL,
  'another person cannot insert a room plan for the owner'
);

SELECT lives_ok(
  $$UPDATE public.room_plans
    SET name = 'hijack'
    WHERE id = 'dddd1111-dddd-4ddd-8ddd-dddddddddddd'$$,
  'cross-user room_plans update is a no-op under RLS'
);

SELECT is(
  (SELECT count(*)::int FROM public.room_plans WHERE name = 'hijack'),
  0,
  'another person cannot update the room plan'
);

SELECT lives_ok(
  $$DELETE FROM public.room_plans
    WHERE id = 'dddd1111-dddd-4ddd-8ddd-dddddddddddd'$$,
  'cross-user room_plans delete is a no-op under RLS'
);

SELECT is(
  (SELECT count(*)::int FROM public.room_plans WHERE id = 'dddd1111-dddd-4ddd-8ddd-dddddddddddd'),
  0,
  'another person still cannot see the room plan after delete attempt'
);

RESET role;
SELECT is(
  (SELECT count(*)::int FROM public.room_plans WHERE id = 'dddd1111-dddd-4ddd-8ddd-dddddddddddd'),
  1,
  'owner room plan still exists after cross-user delete attempt'
);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated"}',
  true
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('studio-renders', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee/a.jpg', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$$,
  '42501',
  NULL,
  'authenticated cannot upload a studio render'
);

-- 20-per-owner limit.
RESET role;
DO $$
DECLARE
  i integer;
BEGIN
  FOR i IN 1..19 LOOP
    INSERT INTO public.room_plans (owner_id, dimensions)
    VALUES (
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      '{"lengthCm":400,"widthCm":300,"heightCm":240}'::jsonb
    );
  END LOOP;
END $$;

SELECT throws_ok(
  $$INSERT INTO public.room_plans (owner_id, dimensions)
    VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '{"lengthCm":400,"widthCm":300,"heightCm":240}'::jsonb)$$,
  'P0001',
  'room_plan_limit',
  'the 20th extra room plan is rejected'
);

SELECT throws_ok(
  $$INSERT INTO public.credit_transactions (
    owner_id, delta, kind, idempotency_key, metadata
  ) VALUES (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    0,
    'generation_debit',
    'delta0:reject',
    '{}'::jsonb
  )$$,
  '23514',
  NULL,
  'delta=0 is rejected for a non-revoke kind'
);

SELECT * FROM finish();
ROLLBACK;
