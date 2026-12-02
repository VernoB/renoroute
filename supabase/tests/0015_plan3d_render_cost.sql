-- A 3D plan render costs 2 credits, and a failed render refunds exactly 2, once.
BEGIN;
SELECT plan(5);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  'abababab-abab-4bab-8bab-abababababab',
  'authenticated', 'authenticated', 'person-ab@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

UPDATE public.profiles SET consent_ai_at = now() WHERE id = 'abababab-abab-4bab-8bab-abababababab';

INSERT INTO public.room_plans (id, owner_id, dimensions)
VALUES (
  'abab1111-abab-4bab-8bab-abababababab',
  'abababab-abab-4bab-8bab-abababababab',
  '{"lengthCm":400,"widthCm":300,"heightCm":240}'::jsonb
);

INSERT INTO public.studio_images (id, session_id, owner_id, status, debit_key, kind, plan_id)
VALUES (
  'abab2222-abab-4bab-8bab-abababababab', NULL,
  'abababab-abab-4bab-8bab-abababababab', 'pending',
  'plan3d:abab1111-abab-4bab-8bab-abababababab:req-1', 'plan3d_restyle',
  'abab1111-abab-4bab-8bab-abababababab'
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'abababab-abab-4bab-8bab-abababababab'),
  2,
  'the signup grant gives 2 credits'
);

SELECT is(
  (SELECT ok FROM public.credit_debit(
    'abababab-abab-4bab-8bab-abababababab', 2,
    'plan3d:abab1111-abab-4bab-8bab-abababababab:req-1',
    'studio_image', 'abab2222-abab-4bab-8bab-abababababab', '{}'::jsonb
  )),
  true,
  'a 3D render debits 2 credits'
);

SELECT is(
  (SELECT balance FROM public.credit_balances WHERE owner_id = 'abababab-abab-4bab-8bab-abababababab'),
  0,
  'the balance drops by 2'
);

SELECT is(
  (SELECT out_balance FROM public.credit_refund_generation('abab2222-abab-4bab-8bab-abababababab')),
  2,
  'a failed 3D render refunds exactly 2 credits'
);

SELECT is(
  (SELECT out_balance FROM public.credit_refund_generation('abab2222-abab-4bab-8bab-abababababab')),
  2,
  'a second refund call does not refund again'
);

SELECT * FROM finish();
ROLLBACK;
