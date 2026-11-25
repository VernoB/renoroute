import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  compareMigrationVersions,
  enumAddViolations,
  enumValuesUsedAfterAdd,
  fileOwnsTransaction,
  listMigrationFiles,
  migrationVersion,
} from './enum-migration.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const migrationsDir = path.join(repoRoot, 'supabase/migrations');

test('migration versions sort the way the Supabase CLI does', () => {
  assert.equal(compareMigrationVersions('0005', '0006') < 0, true);
  assert.equal(compareMigrationVersions('0006', '00061') < 0, true);
  assert.equal(compareMigrationVersions('00061', '0007') < 0, true);
  const names = listMigrationFiles(migrationsDir);
  const enumFile = names.indexOf('0006_measure_code_values.sql');
  const seedFile = names.indexOf('00061_measure_benchmarks_seed.sql');
  assert.equal(enumFile >= 0 && seedFile === enumFile + 1, true);
  assert.equal(names[names.length - 1], '0011_publish_ns.sql');
});

test('a new enum value cannot be used in the same migration file', () => {
  const bad = `
    alter type public.measure_code add value 'ground_source_heat_pump';
    insert into public.measure_benchmarks (measure) values ('ground_source_heat_pump');
  `;
  assert.deepEqual(enumValuesUsedAfterAdd(bad), ['ground_source_heat_pump']);
  const split = `alter type public.measure_code add value if not exists 'ground_source_heat_pump';`;
  assert.deepEqual(enumValuesUsedAfterAdd(split), []);
});

test('checked-in migrations do not use an enum value added in the same file', () => {
  assert.deepEqual(enumAddViolations(migrationsDir), []);
});

test('production still needs every migration after 0005, enum values before the seed', () => {
  const pending = listMigrationFiles(migrationsDir).filter((name) => {
    const version = migrationVersion(name) ?? '';
    return compareMigrationVersions(version, '0005') > 0;
  });
  assert.deepEqual(pending, [
    '0006_measure_code_values.sql',
    '00061_measure_benchmarks_seed.sql',
    '0007_payments_provider.sql',
    '0008_canada_coverage.sql',
    '0009_ns_rebate_drafts.sql',
    '0010_ns_power_draft.sql',
    '0011_publish_ns.sql',
  ]);
  const enumSql = readFileSync(path.join(migrationsDir, pending[0] ?? ''), 'utf8');
  const seedSql = readFileSync(path.join(migrationsDir, pending[1] ?? ''), 'utf8');
  assert.equal(fileOwnsTransaction(enumSql), false);
  assert.equal(fileOwnsTransaction(seedSql), false);
  assert.equal(enumSql.includes('insert into'), false);
  assert.match(seedSql, /ground_source_heat_pump/);
  const workflow = readFileSync(path.join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
  assert.match(workflow, /apply-migrations-sequentially\.ts --run/);
});
