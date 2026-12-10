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
    assert.match(workflow, /workflow_dispatch/);
    assert.match(workflow, /pages: write/);
    assert.match(workflow, /id-token: write/);
    assert.match(workflow, /name: github-pages/);
    assert.match(workflow, /cancel-in-progress:\s*false/);
    assert.match(workflow, /needs:\s*build/);
    assert.match(workflow, /upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9/);
    assert.match(workflow, /deploy-pages@368f82528645a54fb793d4d04e342629a3f51346/);
    assert.match(workflow, /exit 1/);
    assert.doesNotMatch(workflow, /if \(!url && !key\) process\.exit\(0\)/);
    assert.match(workflow, /apps\/mobile\/\*\*/);
    assert.match(workflow, /expo export --platform web --output-dir dist-web/);
    assert.match(workflow, /EXPO_WEB_BASE_URL: \/app/);
    assert.match(workflow, /EXPO_NO_DOTENV: '1'/);
    assert.match(workflow, /EXPO_PUBLIC_APP_ENV: production/);
    assert.match(workflow, /EXPO_PUBLIC_E2E: '0'/);
    assert.match(workflow, /apps\/landing\/_site\/app/);
    assert.match(workflow, /404\.html/);
    assert.match(workflow, /delete-account\.html/);
    assert.doesNotMatch(workflow, /EXPO_PUBLIC_REVENUECAT/);
    assert.match(
      workflow,
      /EXPO_PUBLIC_STRIPE_CHECKOUT_ENABLED: \$\{\{ vars\.EXPO_PUBLIC_STRIPE_CHECKOUT_ENABLED \}\}/,
    );
    assert.doesNotMatch(workflow, /EXPO_PUBLIC_STRIPE_SECRET_KEY/);
    assert.match(workflow, /robots\.txt sitemap\.xml/);
    assert.match(config, /https:\/\/renoroute\.app\//);
    assert.doesNotMatch(config, /renoroute-landing/);
    assert.doesNotMatch(workflow, /EXPO_WEB_BASE_URL: \/renoroute\/app/);
    assert.equal(
      existsSync(path.join(repoRoot, 'apps/landing/.github/workflows/pages.yml')),
      false,
    );
    assert.equal(existsSync(path.join(repoRoot, 'apps/landing/CNAME')), false);
    assert.equal(existsSync(path.join(repoRoot, 'CNAME')), false);
  });

  it('landing copy names New Brunswick and Nova Scotia and drops the provisional name', () => {
    const i18n = readFileSync(path.join(repoRoot, 'apps/landing/i18n.js'), 'utf8');
    const index = readFileSync(path.join(repoRoot, 'apps/landing/index.html'), 'utf8');
    assert.match(i18n, /Nouvelle-Écosse/);
    assert.match(i18n, /Nova Scotia/);
    assert.doesNotMatch(i18n, /nom provisoire/);
    assert.doesNotMatch(i18n, /working name/);
    assert.doesNotMatch(i18n, /RénoRoute/);
    assert.doesNotMatch(index, /renoroute-landing/);
    assert.doesNotMatch(index, /nom provisoire/);
    assert.match(index, /https:\/\/renoroute\.app\//);
    assert.doesNotMatch(index, /vernob\.github\.io\/renoroute/);
    assert.match(i18n, /ctaOpenApp:\s*"Ouvrir l'app"/);
    assert.match(i18n, /ctaOpenApp:\s*'Open the app'/);
    assert.match(index, /href="\.\/app\/"/);
    assert.doesNotMatch(index, /[A-Z0-9._%+-]+@example\.com/i);
  });
});
