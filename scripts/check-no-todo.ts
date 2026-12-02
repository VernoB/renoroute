import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(ROOT, 'docs', 'todo-baseline.json');
const TEXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.sql',
  '.md',
  '.json',
  '.yml',
  '.yaml',
  '.example',
]);

const FEATURE = [
  /^supabase\/functions\/(studio|transcribe-voice-note|visualize-renovation|revenuecat-webhook|stripe-webhook|create-checkout-session|start-store-purchase|_shared)\//,
  /^packages\/shared\/src\/(credits|studio|configurator|voice|plan3d|ai|payments|legal|i18n)\//,
  /^apps\/mobile\/src\/features\/(credits|studio|configurator|voice|plan3d|payments|visualize)\//,
  /^supabase\/migrations\/001[6-9]/,
  /^supabase\/tests\/001[1-9]/,
  /^docs\/(credits-runbook|05-security|06-ai-pipeline)\.md$/,
  /^\.env\.example$/,
];

const TOKEN = /TODO|FIXME|XXX|HACK|TBD|placeholder price|lorem/g;

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-web',
  'web-build',
  '.expo',
  'coverage',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) {
      continue;
    }
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      walk(full, out);
      continue;
    }
    const ext = path.extname(name);
    if (TEXT.has(ext) || name === '.env.example') {
      out.push(path.relative(ROOT, full).replaceAll('\\', '/'));
    }
  }
  return out;
}

function count(file: string): number {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  return text.match(TOKEN)?.length ?? 0;
}

function isFeature(file: string): boolean {
  return FEATURE.some((pattern) => pattern.test(file));
}

const files = walk(ROOT).filter(
  (file) =>
    !file.startsWith('dev_prompt') &&
    !file.startsWith('prompt_') &&
    !file.startsWith('docs/dev_prompt') &&
    file !== 'docs/todo-baseline.json',
);
const featureHits: string[] = [];
const outside: Record<string, number> = {};
for (const file of files) {
  const hits = count(file);
  if (hits === 0) {
    continue;
  }
  if (isFeature(file)) {
    featureHits.push(`${file} (${hits})`);
  } else {
    outside[file] = hits;
  }
}

if (process.argv.includes('--write-baseline')) {
  writeFileSync(BASELINE, `${JSON.stringify(outside, null, 2)}\n`);
  console.log(`wrote ${Object.keys(outside).length} files`);
  process.exit(featureHits.length === 0 ? 0 : 1);
}

const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, number>;
const problems: string[] = [];
if (featureHits.length > 0) {
  problems.push(`feature scope: ${featureHits.join(', ')}`);
}
for (const [file, hits] of Object.entries(outside)) {
  const allowed = baseline[file];
  if (allowed === undefined) {
    problems.push(`new file ${file} (${hits})`);
  } else if (hits > allowed) {
    problems.push(`${file} rose from ${allowed} to ${hits}`);
  }
}
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('no-todo ratchet ok');
