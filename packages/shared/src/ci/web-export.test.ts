import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PAGES_APP_BASE_PATH } from '../auth/redirects.ts';
import { injectWebBaseHref, urlsOutsideBase } from './web-export.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

test('the pages fallback keeps the app under its base path', () => {
  const html = injectWebBaseHref(
    '<html><head><title>RenoRoute</title></head></html>',
    PAGES_APP_BASE_PATH,
  );
  assert.match(html, /<base href="\/renoroute\/app\/">/);
  assert.deepEqual(urlsOutsideBase(html, PAGES_APP_BASE_PATH), []);
  assert.deepEqual(urlsOutsideBase('<script src="/_expo/app.js"></script>', PAGES_APP_BASE_PATH), [
    '/_expo/app.js',
  ]);
  const fallback = readFileSync(path.join(repoRoot, 'apps/landing/404.html'), 'utf8');
  assert.match(fallback, /\/renoroute\/app/);
  assert.match(fallback, /index\.html/);
  assert.match(fallback, /Page introuvable/);
  assert.match(fallback, /Page not found/);
  assert.doesNotMatch(fallback, /example\.com/);
});
