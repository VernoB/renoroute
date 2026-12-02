import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function leaves(value: unknown, prefix = ''): Array<[string, string]> {
  if (typeof value === 'string') {
    return [[prefix, value]];
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    leaves(child, prefix.length === 0 ? key : `${prefix}.${key}`),
  );
}

test('new mobile copy does not mention web checkout or a URL', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  for (const file of ['fr.json', 'en.json']) {
    const catalog = JSON.parse(readFileSync(join(dir, file), 'utf8')) as unknown;
    for (const [key, value] of leaves(catalog)) {
      if (
        !key.startsWith('studio.') &&
        !key.startsWith('credits.') &&
        !key.startsWith('configurator.') &&
        !key.startsWith('voice.') &&
        !key.startsWith('plan3d.') &&
        !key.startsWith('legal.')
      ) {
        continue;
      }
      assert.equal(/stripe/i.test(value), false, key);
      assert.equal(/https?:\/\//i.test(value), false, key);
      assert.equal(/website|browser|site web|navigateur/i.test(value), false, key);
    }
  }
});
