import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BRAND } from '../config/brand.ts';
import { legalContactEmail, legalPageUrl, PROCESSORS, RETENTION } from './processors.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

function landing(name: string): string {
  return readFileSync(path.join(repoRoot, 'apps/landing', name), 'utf8');
}

test('the draft lists processors, countries, retention, and a contact', () => {
  assert.equal(
    PROCESSORS.some((row) => row.name === 'Supabase' && row.country === 'CA'),
    true,
  );
  assert.equal(
    PROCESSORS.some((row) => row.name === 'Stripe' && row.country === 'US'),
    true,
  );
  assert.equal(
    PROCESSORS.some((row) => row.name === 'RevenueCat' && row.purpose === 'payments_iap'),
    true,
  );
  assert.equal(RETENTION.waitlistMonths, 24);
  assert.equal(RETENTION.paymentsYears, 6);
  assert.equal(legalContactEmail(), BRAND.supportEmail);
});

test('privacy and terms are published bilingual; catalog keeps processor keys', () => {
  const privacy = landing('privacy.html');
  const terms = landing('terms.html');
  const catalog = landing('i18n.js');
  assert.match(privacy, /id="en"/);
  assert.match(privacy, /id="fr"/);
  assert.match(privacy, /Privacy Policy/);
  assert.match(privacy, /Politique de confidentialité/);
  assert.doesNotMatch(privacy, /data-i18n="pp\.draft"/);
  assert.doesNotMatch(terms, /data-i18n="tos\.draft"/);
  assert.doesNotMatch(terms, /noindex/);
  assert.doesNotMatch(terms, /draft-banner/);
  assert.doesNotMatch(terms, /brouillon/i);
  assert.doesNotMatch(terms, /draft/i);
  assert.match(terms, /version 2026-12/);
  assert.match(catalog, /pp\.processors/);
  assert.match(catalog, /tos\.h1/);
  for (const row of PROCESSORS) {
    assert.match(privacy, new RegExp(row.name));
  }
  assert.match(privacy, /24 months/);
  assert.match(privacy, /24 mois/);
  assert.match(privacy, /support@renoroute\.app/);
  assert.match(catalog, /{{contactEmail}}/);
});

test('landing publishes robots.txt and a sitemap for the four public pages', () => {
  const robots = landing('robots.txt');
  const sitemap = landing('sitemap.xml');
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Sitemap: https:\/\/renoroute\.app\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/app\//);
  for (const page of ['/', '/privacy.html', '/terms.html', '/delete-account.html']) {
    assert.match(sitemap, new RegExp(`<loc>https://renoroute\\.app${page.replace('/', '\\/')}`));
  }
});

test('placeholder proof cards stay hidden until real testimonials exist', () => {
  const index = landing('index.html');
  const catalog = landing('i18n.js');
  assert.doesNotMatch(index, /class="placeholder"/);
  assert.doesNotMatch(index, /data-i18n="phBadge"/);
  assert.doesNotMatch(catalog, /phBadge/);
  assert.doesNotMatch(catalog, /Espace réservé/);
  assert.doesNotMatch(catalog, /Placeholder/);
  assert.match(index, /class="founder"/);
});

test('legalPageUrl points at the landing files', () => {
  assert.equal(legalPageUrl('privacy', 'https://example.com'), 'https://example.com/privacy.html');
  assert.equal(legalPageUrl('terms', 'https://example.com/'), 'https://example.com/terms.html');
  assert.equal(
    legalPageUrl('deleteAccount', 'https://example.com'),
    'https://example.com/delete-account.html',
  );
});

test('the Play deletion page is bilingual and lists deleted versus kept data', () => {
  const page = landing('delete-account.html');
  const catalog = landing('i18n.js');
  assert.match(page, /id="en"/);
  assert.match(page, /id="fr"/);
  assert.match(page, /Delete your RenoRoute account/);
  assert.match(page, /Supprimer votre compte RenoRoute/);
  assert.match(page, /What is deleted/);
  assert.match(page, /What is kept/);
  assert.match(page, /Ce qui est effacé/);
  assert.match(page, /Ce qui est conservé/);
  assert.match(page, /SUPPRIMER/);
  assert.match(page, /DELETE/);
  assert.match(page, /30 days/);
  assert.match(page, /30 jours/);
  assert.match(page, /support@renoroute\.app/);
  assert.doesNotMatch(page, /id="deleteForm"/);
  assert.match(catalog, /da\.gone/);
  assert.match(catalog, /da\.kept/);
  assert.match(catalog, /footer\.delete/);
  // Legacy mailto form handler remains for older template builds.
  assert.match(landing('app.js'), /deleteForm/);
  assert.match(landing('app.js'), /@example\\.com/);
});
