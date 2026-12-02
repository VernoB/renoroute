-- Studio-audio bucket: owner can read, authenticated cannot upload.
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

-- Service role seeds an object in the owner's folder.
INSERT INTO storage.objects (bucket_id, name, owner)
VALUES (
  'studio-audio',
  'ffffffff-ffff-4fff-8fff-ffffffffffff/sess/q-1-fr.mp3',
  'ffffffff-ffff-4fff-8fff-ffffffffffff'
);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'ffffffff-ffff-4fff-8fff-ffffffffffff', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated"}',
  true
);

SELECT is(
  (
    SELECT count(*)::int FROM storage.objects
    WHERE bucket_id = 'studio-audio'
      AND name = 'ffffffff-ffff-4fff-8fff-ffffffffffff/sess/q-1-fr.mp3'
  ),
  1,
  'owner can read their studio-audio object'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES (
      'studio-audio',
      'ffffffff-ffff-4fff-8fff-ffffffffffff/upload.mp3',
      'ffffffff-ffff-4fff-8fff-ffffffffffff'
    )$$,
  '42501',
  NULL,
  'authenticated cannot upload to studio-audio'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES (
      'studio-audio',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/other.mp3',
      'ffffffff-ffff-4fff-8fff-ffffffffffff'
    )$$,
  '42501',
  NULL,
  'authenticated cannot upload into another folder'
);

RESET role;

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  'aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbaaaa',
  'authenticated', 'authenticated', 'person-g@example.com', '',
  now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbaaaa', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbaaaa","role":"authenticated"}',
  true
);

SELECT is(
  (
    SELECT count(*)::int FROM storage.objects
    WHERE bucket_id = 'studio-audio'
      AND name = 'ffffffff-ffff-4fff-8fff-ffffffffffff/sess/q-1-fr.mp3'
  ),
  0,
  'another authenticated user cannot read studio-audio'
);

SELECT * FROM finish();
ROLLBACK;
