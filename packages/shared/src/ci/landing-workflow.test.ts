import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('landing pages workflow', () => {
  it('deploys the landing against the same public Supabase variables as the app', () => {
    const workflow = readFileSync(
      path.join(repoRoot, '.github/workflows/landing-pages.yml'),
      'utf8',
    );
    const mobile = readFileSync(path.join(repoRoot, 'apps/mobile/src/lib/supabase.ts'), 'utf8');
    const config = readFileSync(path.join(repoRoot, 'apps/landing/config.js'), 'utf8');
    assert.match(workflow, /EXPO_PUBLIC_SUPABASE_URL/);
    assert.match(workflow, /EXPO_PUBLIC_SUPABASE_ANON_KEY/);
    assert.match(mobile, /EXPO_PUBLIC_SUPABASE_URL/);
    assert.match(mobile, /EXPO_PUBLIC_SUPABASE_ANON_KEY/);
    assert.match(config, /ujqqgsxpnwrqyqsosdnt/);
    assert.match(config, /supabaseAnonKey: ''/);
    assert.match(workflow, /apps\/landing\/\*\*/);
    assert.match(workflow, /working-directory:\s*apps\/landing/);
    assert.equal(
      existsSync(path.join(repoRoot, 'apps/landing/.github/workflows/pages.yml')),
      false,
    );
  });
});
