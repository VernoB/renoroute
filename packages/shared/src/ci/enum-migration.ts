import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** Same shape as the Supabase CLI: `^([0-9]+)_(.*)\.sql$`. */
export const MIGRATION_FILE_PATTERN = /^([0-9]+)_(.*)\.sql$/u;

/**
 * Numeric prefix order. `00061` is 61, so it sorts after `0011` (11).
 * Same-width zero-padded prefixes keep lexical order and numeric order identical.
 */
export function compareMigrationVersions(a: string, b: string): number {
  const left = BigInt(a);
  const right = BigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Fails when prefixes differ in width or are not strictly increasing in filename order.
 * `0006`, `00061`, `0007` is rejected because 61 is followed by 7.
 */
export function migrationPrefixProblems(filenames: string[]): string[] {
  const problems: string[] = [];
  const width = migrationVersion(filenames[0] ?? '')?.length ?? 0;
  for (let index = 0; index < filenames.length; index += 1) {
    const name = filenames[index] ?? '';
    const version = migrationVersion(name);
    if (version === undefined) {
      problems.push(`${name} has no numeric prefix`);
      continue;
    }
    if (version.length !== width) {
      problems.push(`${name} prefix width ${version.length}, expected ${width}`);
    }
    const previousName = filenames[index - 1];
    const previous = previousName === undefined ? undefined : migrationVersion(previousName);
    if (previous !== undefined && BigInt(version) <= BigInt(previous)) {
      problems.push(`${name} (${version}) is not greater than ${previousName} (${previous})`);
    }
  }
  return problems;
}

export function migrationVersion(filename: string): string | undefined {
  return MIGRATION_FILE_PATTERN.exec(filename)?.[1];
}

export function listMigrationFiles(migrationsDir: string): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => migrationVersion(name) !== undefined)
    .sort((a, b) => compareMigrationVersions(migrationVersion(a) ?? '', migrationVersion(b) ?? ''));
}

const ADD_VALUE = /alter\s+type\s+[\w.]+\s+add\s+value\s+(?:if\s+not\s+exists\s+)?'([^']+)'/giu;

const TRANSACTION_CONTROL =
  /^(?:begin|start\s+transaction|commit|end|abort|rollback|prepare\s+transaction)\b/iu;

/** True when the file authors its own transaction, matching the Supabase CLI. */
export function fileOwnsTransaction(sql: string): boolean {
  return sql
    .split(';')
    .map((part) =>
      part
        .replace(/\/\*[\s\S]*?\*\//gu, '')
        .replace(/--[^\n]*/gu, '')
        .trim(),
    )
    .some((statement) => TRANSACTION_CONTROL.test(statement));
}

/**
 * Labels added with `ALTER TYPE ... ADD VALUE` and then referenced later in the same file.
 * Postgres rejects that inside one transaction (55P04) until the adding transaction commits.
 */
export function enumValuesUsedAfterAdd(sql: string): string[] {
  const problems: string[] = [];
  for (const match of sql.matchAll(ADD_VALUE)) {
    const label = match[1];
    if (label === undefined || match.index === undefined) {
      continue;
    }
    const after = sql.slice(match.index + match[0].length);
    const used = new RegExp(`'${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`, 'u');
    if (used.test(after)) {
      problems.push(label);
    }
  }
  return problems;
}

export function enumAddViolations(migrationsDir: string): { file: string; labels: string[] }[] {
  const violations: { file: string; labels: string[] }[] = [];
  for (const name of listMigrationFiles(migrationsDir)) {
    const sql = readFileSync(path.join(migrationsDir, name), 'utf8');
    const labels = enumValuesUsedAfterAdd(sql);
    if (labels.length > 0) {
      violations.push({ file: name, labels });
    }
  }
  return violations;
}
