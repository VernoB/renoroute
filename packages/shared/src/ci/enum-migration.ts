import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** Same shape as the Supabase CLI: `^([0-9]+)_(.*)\.sql$`. */
export const MIGRATION_FILE_PATTERN = /^([0-9]+)_(.*)\.sql$/u;

/**
 * Lexical version order, matching Supabase CLI 2.121 `compareMigrationVersions`
 * and `ORDER BY version` on `schema_migrations.version` (text).
 */
export function compareMigrationVersions(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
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
