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
  migrationPrefixProblems,
  migrationVersion,
} from './enum-migration.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const migrationsDir = path.join(repoRoot, 'supabase/migrations');

test('migration versions sort numerically, so 00061 is after 0011', () => {
  assert.equal(compareMigrationVersions('0005', '0006') < 0, true);
  assert.equal(compareMigrationVersions('0011', '00061') < 0, true);
  assert.equal(compareMigrationVersions('0006', '0007') < 0, true);
  const names = listMigrationFiles(migrationsDir);
  const enumFile = names.indexOf('0006_measure_code_values.sql');
  const seedFile = names.indexOf('0007_measure_benchmarks_seed.sql');
  assert.equal(enumFile >= 0 && seedFile === enumFile + 1, true);
  assert.equal(names[names.length - 1], '0020_fix_claim_store_purchase_intent_nullif.sql');
});

test('migration prefixes are the same width and strictly increasing', () => {
  const lexical = [...listMigrationFiles(migrationsDir)].sort();
  assert.deepEqual(migrationPrefixProblems(lexical), []);
  const uneven = migrationPrefixProblems([
    '0006_measure_code_values.sql',
    '00061_measure_benchmarks_seed.sql',
    '0007_payments_provider.sql',
  ]);
  assert.equal(uneven.length > 0, true);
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

test('migrations after 0005 stay in prefix order, enum values before the seed', () => {
  const pending = listMigrationFiles(migrationsDir).filter((name) => {
    const version = migrationVersion(name) ?? '';
    return compareMigrationVersions(version, '0005') > 0;
  });
  assert.deepEqual(pending, [
    '0006_measure_code_values.sql',
    '0007_measure_benchmarks_seed.sql',
    '0008_payments_provider.sql',
    '0009_canada_coverage.sql',
    '0010_ns_rebate_drafts.sql',
    '0011_ns_power_draft.sql',
    '0012_publish_ns.sql',
    '0013_reviewed_reference_data.sql',
    '0014_function_search_path_and_execute.sql',
    '0015_store_purchase_intents.sql',
    '0016_credits.sql',
    '0017_studio.sql',
    '0018_plan3d.sql',
    '0019_revoke_is_admin_from_anon.sql',
    '0020_fix_claim_store_purchase_intent_nullif.sql',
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
