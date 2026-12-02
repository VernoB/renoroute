-- Anon cannot call is_admin, and published catalog reads still work.
BEGIN;
SELECT plan(4);

SELECT ok(
  NOT has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon cannot execute is_admin'
);

SELECT ok(
  has_function_privilege('authenticated', 'public.is_admin()', 'execute'),
  'authenticated can still execute is_admin for row policies'
);

SET LOCAL role anon;

SELECT lives_ok(
  $$SELECT id FROM public.rebate_programs WHERE is_published LIMIT 1$$,
  'anon can still read published rebate programs'
);

SELECT throws_ok(
  $$SELECT public.is_admin()$$,
  '42501',
  NULL,
  'anon cannot call is_admin as an RPC'
);

SELECT * FROM finish();
ROLLBACK;
