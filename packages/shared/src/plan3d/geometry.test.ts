import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildRoomModel, roomQuantities } from './geometry.ts';
import { cmToFeetInches, feetInchesToCm, parseRoomPlan } from './schema.ts';

const plan = {
  lengthCm: 400,
  widthCm: 300,
  heightCm: 250,
  openings: [
    {
      kind: 'door' as const,
      wall: 'N' as const,
      offsetCm: 20,
      widthCm: 90,
      heightCm: 210,
      sillCm: 0,
    },
    {
      kind: 'window' as const,
      wall: 'E' as const,
      offsetCm: 40,
      widthCm: 100,
      heightCm: 120,
      sillCm: 90,
    },
  ],
  materials: { walls: '#FFFFFF' },
};

test('net wall area equals gross area minus openings', () => {
  const quantities = roomQuantities(buildRoomModel(plan));
  const openingM2 = (90 * 210 + 100 * 120) / 10_000;
  assert.equal(quantities.floorM2, 12);
  assert.equal(quantities.grossWallM2, 35);
  assert.ok(Math.abs(quantities.netWallM2 - (quantities.grossWallM2 - openingM2)) < 0.01);
});

test('overlapping openings and out-of-range sizes are rejected', () => {
  assert.equal(
    parseRoomPlan({
      ...plan,
      openings: [plan.openings[0], { ...plan.openings[0], offsetCm: 50 }],
    }).ok,
    false,
  );
  assert.equal(parseRoomPlan({ ...plan, heightCm: 100 }).ok, false);
});

test('feet and inches round-trip through centimetres', () => {
  const cm = feetInchesToCm(10, 0);
  const back = cmToFeetInches(cm);
  assert.equal(back.feet, 10);
  assert.equal(back.inches, 0);
});
