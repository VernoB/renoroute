import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BRAND } from './brand.ts';

const ACCENTED_PRODUCT_NAME = 'RénoRoute';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

test('BRAND is the only product-identifier contract', () => {
  assert.equal(BRAND.slug, 'renoroute');
  assert.equal(BRAND.scheme, 'renoroute');
  assert.ok(BRAND.name.length > 0);
  assert.equal(BRAND.androidPackage, 'ca.renoroute.app');
  assert.equal(BRAND.androidPackage, BRAND.iosBundleId);
  assert.match(BRAND.iosBundleId, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  assert.equal(BRAND.supportEmail, 'support@renoroute.app');
  assert.doesNotMatch(BRAND.supportEmail, /@example\.com$/i);
  assert.equal(typeof BRAND.legalEntity, 'string');
  assert.equal(BRAND.websiteUrl, 'https://renoroute.app');
  assert.equal(BRAND.name, 'RenoRoute');
});

test('prod contact copy mirrors BRAND.supportEmail and has no @example.com', () => {
  const files = [
    'apps/landing/config.js',
    'apps/landing/index.html',
    'apps/landing/privacy.html',
    'apps/landing/terms.html',
    'apps/landing/delete-account.html',
  ];
  for (const file of files) {
    const text = readFileSync(path.join(repoRoot, file), 'utf8');
    assert.doesNotMatch(text, /[A-Z0-9._%+-]+@example\.com/i, file);
  }
  const config = readFileSync(path.join(repoRoot, 'apps/landing/config.js'), 'utf8');
  assert.match(config, /contactEmail:\s*'support@renoroute\.app'/);
  assert.equal(config.includes(BRAND.supportEmail), true);
});

test('i18n catalogs and the Expo config never use the accented product name', () => {
  const files = [
    'packages/shared/src/i18n/fr.json',
    'packages/shared/src/i18n/en.json',
    'apps/mobile/app.config.ts',
  ];
  for (const file of files) {
    const text = readFileSync(path.join(repoRoot, file), 'utf8');
    assert.equal(text.includes(ACCENTED_PRODUCT_NAME), false, file);
  }
});
