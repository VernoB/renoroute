import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planExportHtml } from './plan-export-html.ts';

test('plan export html escapes titles and includes quantities', () => {
  const html = planExportHtml({
    title: 'Kitchen <3>',
    disclaimer: 'Area estimate, not a quote.',
    lengthCm: 400,
    widthCm: 300,
    heightCm: 240,
    floorM2: 12,
    wallM2: 33.6,
    ceilingM2: 12,
  });
  assert.match(html, /Kitchen &lt;3&gt;/);
  assert.match(html, /12\.0 m/);
  assert.match(html, /Area estimate/);
});
