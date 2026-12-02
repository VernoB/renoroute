import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import pg from 'pg';

/**
 * Two real TCP connections race the last credit against local Supabase.
 * Committed as the two-connection race from fix prompt §3 (dblink_connect is
 * blocked for the non-superuser `postgres` role that runs supabase test db).
 */
function localDbUrl(): string | null {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  const probe = spawnSync('corepack pnpm exec supabase status -o env', {
    encoding: 'utf8',
    cwd: repoRoot,
    timeout: 30_000,
    shell: true,
  });
  if (probe.status !== 0) {
    return null;
  }
  for (const line of (probe.stdout ?? '').split(/\r?\n/)) {
    const match = /^DB_URL=(?:"([^"]*)"|(\S+))$/.exec(line.trim());
    if (match) {
      return match[1] ?? match[2] ?? null;
    }
  }
  return null;
}

test('two connections racing the last credit leave a non-negative balance', async (t) => {
  const url = localDbUrl();
  if (!url) {
    t.skip('local Supabase is not running');
    return;
  }

  const owner = randomUUID();
  const setup = new pg.Client({ connectionString: url });
  await setup.connect();
  try {
    await setup.query(
      `insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, email_change,
        email_change_token_new, recovery_token
      ) values (
        '00000000-0000-0000-0000-000000000000', $1,
        'authenticated', 'authenticated', $2, '',
        now(), '{"provider":"email","providers":["email"]}', '{}',
        now(), now(), '', '', '', ''
      )`,
      [owner, `race-${owner}@example.com`],
    );
    // Signup grants 2. Spend one so exactly one credit remains for the race.
    const spent = await setup.query(
      `select ok from public.credit_debit($1::uuid, 1, $2, 'studio_image', 'setup', '{}'::jsonb)`,
      [owner, `race-node:setup:${owner}`],
    );
    assert.equal(spent.rows[0]?.ok, true);
    const before = await setup.query(
      `select balance from public.credit_balances where owner_id = $1`,
      [owner],
    );
    assert.equal(before.rows[0]?.balance, 1);

    const a = new pg.Client({ connectionString: url });
    const b = new pg.Client({ connectionString: url });
    await a.connect();
    await b.connect();
    try {
      await a.query('begin');
      await a.query(`select 1 from public.credit_balances where owner_id = $1 for update`, [owner]);
      const pendingB = b.query(
        `select ok from public.credit_debit($1, 1, $2, 'studio_image', 'b', '{}'::jsonb)`,
        [owner, `race-node:b:${owner}`],
      );
      const resultA = await a.query(
        `select ok from public.credit_debit($1, 1, $2, 'studio_image', 'a', '{}'::jsonb)`,
        [owner, `race-node:a:${owner}`],
      );
      await a.query('commit');
      const resultB = await pendingB;
      const balance = await setup.query(
        `select balance from public.credit_balances where owner_id = $1`,
        [owner],
      );
      assert.equal(resultA.rows[0]?.ok, true);
      assert.equal(resultB.rows[0]?.ok, false);
      assert.equal(balance.rows[0]?.balance, 0);
    } finally {
      await a.end().catch(() => undefined);
      await b.end().catch(() => undefined);
    }
  } finally {
    await setup.query(`delete from auth.users where id = $1`, [owner]).catch(() => undefined);
    await setup.end().catch(() => undefined);
  }
});
