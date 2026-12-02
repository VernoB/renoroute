import assert from 'node:assert/strict';
import { test } from 'node:test';

import { configuratorCatalog, defaultSelections } from './catalog.ts';

test('every room has surfaces, bilingual labels, valid colors, and unique ids', () => {
  const catalog = configuratorCatalog();
  const ids = new Set<string>();
  assert.ok(catalog.length >= 5);
  for (const room of catalog) {
    assert.ok(room.surfaces.length >= 1);
    assert.ok(room.label.fr.length > 0);
    assert.ok(room.label.en.length > 0);
    for (const surface of room.surfaces) {
      assert.ok(surface.label.fr.length > 0);
      assert.ok(surface.label.en.length > 0);
      for (const option of surface.options) {
        assert.equal(ids.has(option.id), false, option.id);
        ids.add(option.id);
        assert.match(option.hex, /^#[0-9A-Fa-f]{6}$/);
        assert.ok(option.label.fr.length > 0);
        assert.ok(option.label.en.length > 0);
        assert.equal(
          /benjamin|sherwin|behr|fandeck|\b[A-Z]{2,}\d{2,}/i.test(option.label.en),
          false,
        );
      }
    }
  }
});

test('defaults pick the first finish on each surface', () => {
  const catalog = configuratorCatalog();
  const kitchen = defaultSelections(catalog, 'kitchen');
  assert.equal(typeof kitchen.wall, 'string');
  assert.equal(kitchen.wall?.startsWith('kitchen-wall-'), true);
});
