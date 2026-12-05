import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BRAND } from '../config/brand.ts';
import {
  authRedirectUrls,
  HOSTED_AUTH_CALLBACK,
  isAllowedAuthRedirect,
  isAllowedWebOrigin,
  LOCAL_SUPABASE_AUTH_CALLBACK,
  NATIVE_AUTH_CALLBACK,
  PAGES_APP_BASE_PATH,
  PAGES_WEB_ORIGIN,
  PRODUCTION_WEB_ORIGIN,
  redirectForPlatform,
  SUPABASE_PROJECT_REF,
} from './redirects.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const PAGES_AUTH_CALLBACK = `${PAGES_WEB_ORIGIN}${PAGES_APP_BASE_PATH}/auth/callback`;

test('web and native redirects are an exact allow-list', () => {
  assert.equal(redirectForPlatform('ios', 'https://evil.example'), NATIVE_AUTH_CALLBACK);
  assert.equal(redirectForPlatform('android'), NATIVE_AUTH_CALLBACK);
  assert.equal(NATIVE_AUTH_CALLBACK, 'renoroute://auth/callback');
  assert.equal(
    redirectForPlatform('web', 'http://127.0.0.1:8081'),
    'http://127.0.0.1:8081/auth/callback',
  );
  assert.equal(redirectForPlatform('web', 'https://evil.example'), null);
  assert.equal(isAllowedAuthRedirect('https://evil.example/auth/callback'), false);
  assert.equal(isAllowedAuthRedirect('http://127.0.0.1:8081/auth/callback?next=/'), false);
  assert.equal(isAllowedAuthRedirect(NATIVE_AUTH_CALLBACK), true);
  assert.equal(isAllowedAuthRedirect('https://example.com/auth/callback'), true);
  assert.equal(isAllowedWebOrigin(PAGES_WEB_ORIGIN), true);
  assert.equal(isAllowedWebOrigin(`${PAGES_WEB_ORIGIN}/`), true);
  assert.equal(redirectForPlatform('web', PAGES_WEB_ORIGIN), PAGES_AUTH_CALLBACK);
  assert.equal(PAGES_AUTH_CALLBACK, 'https://vernob.github.io/renoroute/app/auth/callback');
  assert.equal(isAllowedAuthRedirect(PAGES_AUTH_CALLBACK), true);
  assert.equal(isAllowedAuthRedirect(`${PAGES_WEB_ORIGIN}/auth/callback`), false);
  assert.equal(isAllowedAuthRedirect(`${PAGES_WEB_ORIGIN}/other/auth/callback`), false);
  assert.equal(
    isAllowedAuthRedirect('https://vernob.github.io.evil.example/renoroute/app/auth/callback'),
    false,
  );
  assert.equal(
    redirectForPlatform('web', 'http://localhost:8081'),
    'http://localhost:8081/auth/callback',
  );
  assert.equal(PRODUCTION_WEB_ORIGIN, 'https://example.com');
  assert.match(PRODUCTION_WEB_ORIGIN, /^https:\/\/[^/]+$/);
  const redirectsSrc = readFileSync(
    path.join(repoRoot, 'packages/shared/src/auth/redirects.ts'),
    'utf8',
  );
  assert.match(redirectsSrc, /PRODUCTION_WEB_ORIGIN\s*=\s*'https:\/\/example\.com'/);
  assert.doesNotMatch(redirectsSrc, /PRODUCTION_WEB_ORIGIN\s*=\s*BRAND\.websiteUrl/);
  assert.equal(typeof BRAND.websiteUrl, 'string');
  assert.equal(SUPABASE_PROJECT_REF, 'ujqqgsxpnwrqyqsosdnt');
});

test('local auth config and the setup doc list every app redirect', () => {
  const toml = readFileSync(path.join(repoRoot, 'supabase/config.toml'), 'utf8');
  const setup = readFileSync(path.join(repoRoot, 'docs/auth-setup.md'), 'utf8');
  for (const url of authRedirectUrls()) {
    assert.equal(toml.includes(url), true, url);
    assert.equal(setup.includes(url), true, url);
    const checklist = setup.split('## 5b.')[1]?.split('## 6.')[0] ?? '';
    assert.equal(
      checklist.split('\n').some((line) => line.startsWith('- [ ]') && line.includes(url)),
      true,
      url,
    );
  }
  assert.equal(setup.includes(HOSTED_AUTH_CALLBACK), true);
  assert.equal(setup.includes(LOCAL_SUPABASE_AUTH_CALLBACK), true);
  assert.equal(setup.includes(SUPABASE_PROJECT_REF), true);
});
