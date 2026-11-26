import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  compareMigrationVersions,
  fileOwnsTransaction,
  listMigrationFiles,
  migrationVersion,
} from '../packages/shared/src/ci/enum-migration.ts';

export const DB_CONTAINER = 'supabase_db_RenoRoute';
export const PROOF_DB = 'migration_proof';

function run(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: 'utf8', shell: false });
  if (result.status !== 0) {
    const detail = result.stderr || result.stdout || result.error?.message || 'no output';
    throw new Error(`${command} ${args.join(' ')} failed: ${detail}`);
  }
  return result.stdout;
}

function psql(database: string, args: string[]): string {
  return run('docker', [
    'exec',
    DB_CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    database,
    '-v',
    'ON_ERROR_STOP=1',
    ...args,
  ]);
}

function recreateProofDatabase(): void {
  run('docker', [
    'exec',
    DB_CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${PROOF_DB}' AND pid <> pg_backend_pid();`,
  ]);
  run('docker', [
    'exec',
    DB_CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    `DROP DATABASE IF EXISTS ${PROOF_DB};`,
  ]);
  run('docker', [
    'exec',
    DB_CONTAINER,
    'pg_dump',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '--schema-only',
    '--no-owner',
    '--no-privileges',
    '-n',
    'storage',
    '-n',
    'extensions',
    '-f',
    '/tmp/migration-proof-base.sql',
  ]);
  run('docker', [
    'exec',
    DB_CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-c',
    `CREATE DATABASE ${PROOF_DB};`,
  ]);
  psql(PROOF_DB, [
    '-c',
    `CREATE SCHEMA IF NOT EXISTS auth;
     CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
     CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;`,
  ]);
  psql(PROOF_DB, ['-f', '/tmp/migration-proof-base.sql']);
  psql(PROOF_DB, [
    '-c',
    `DO $$ DECLARE policy_name text; BEGIN
       FOR policy_name IN
         SELECT pol.polname FROM pg_policy pol
         JOIN pg_class cls ON cls.oid = pol.polrelid
         JOIN pg_namespace nsp ON nsp.oid = cls.relnamespace
         WHERE nsp.nspname = 'storage' AND cls.relname = 'objects'
       LOOP
         EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', policy_name);
       END LOOP;
     END $$;`,
  ]);
}

export function applyMigrationsSequentially(repoRoot: string): string[] {
  const migrationsDir = path.join(repoRoot, 'supabase/migrations');
  const files = listMigrationFiles(migrationsDir);
  recreateProofDatabase();
  for (const name of files) {
    const version = migrationVersion(name);
    if (version === undefined) {
      continue;
    }
    const hostPath = path.join(migrationsDir, name);
    const sql = readFileSync(hostPath, 'utf8');
    const containerPath = `/tmp/${name}`;
    run('docker', ['cp', hostPath, `${DB_CONTAINER}:${containerPath}`]);
    const args = fileOwnsTransaction(sql)
      ? ['-f', containerPath]
      : ['--single-transaction', '-f', containerPath];
    psql(PROOF_DB, args);
    process.stdout.write(
      `applied ${name} (${fileOwnsTransaction(sql) ? 'authored transaction' : 'one transaction'})\n`,
    );
  }
  const labels = psql(PROOF_DB, [
    '-tAc',
    `select string_agg(enumlabel, ',' order by enumsortorder)
     from pg_enum
     where enumtypid = 'public.measure_code'::regtype
       and enumlabel in ('ground_source_heat_pump', 'electrical_panel_upgrade', 'drain_water_heat_recovery');`,
  ]).trim();
  const rows = psql(PROOF_DB, ['-tAc', 'select count(*) from public.measure_benchmarks;']).trim();
  if (
    labels !== 'ground_source_heat_pump,electrical_panel_upgrade,drain_water_heat_recovery' &&
    labels.split(',').sort().join(',') !==
      'drain_water_heat_recovery,electrical_panel_upgrade,ground_source_heat_pump'
  ) {
    throw new Error(`measure_code values missing after sequential apply: ${labels}`);
  }
  if (rows !== '15') {
    throw new Error(`expected 15 benchmark rows, got ${rows}`);
  }
  const heatPump = psql(PROOF_DB, [
    '-tAc',
    `select status || '|' || is_published::text
     from public.rebate_programs
     where slug = 'ca-national-heat-pump-rebate';`,
  ]).trim();
  if (heatPump !== 'announced|true') {
    throw new Error(`national heat pump row missing after sequential apply: ${heatPump}`);
  }
  const loan = psql(PROOF_DB, [
    '-tAc',
    `select is_published::text from public.rebate_programs where slug = 'ca-greener-homes-loan';`,
  ]).trim();
  if (loan !== 'false') {
    throw new Error(`greener homes loan must stay unpublished, got ${loan}`);
  }
  return files;
}

function dropProofDatabase(): void {
  try {
    run('docker', [
      'exec',
      DB_CONTAINER,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-c',
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${PROOF_DB}' AND pid <> pg_backend_pid(); DROP DATABASE IF EXISTS ${PROOF_DB};`,
    ]);
  } catch {
    // Best-effort cleanup of the throwaway database.
  }
}

if (process.argv.includes('--run')) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const files = applyMigrationsSequentially(repoRoot);
    const pending = files.filter((name) => {
      const version = migrationVersion(name) ?? '';
      return compareMigrationVersions(version, '0005') > 0;
    });
    process.stdout.write(`sequential migrations ok\npending after 0005:\n${pending.join('\n')}\n`);
  } finally {
    dropProofDatabase();
  }
}
