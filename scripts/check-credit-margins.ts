import {
  DECIDED_PACK_CENTS,
  grossFloorCad,
  PACK_FLOOR_CENTS,
  SESSION_ALLOWANCE_USD,
  WORST_CASE_IMAGE_COST_USD,
} from '../packages/shared/src/ai/models.ts';

const joined = process.argv.join(' ');
if (/ujqqgsxpnwrqyqsosdnt|supabase\.co/i.test(joined)) {
  console.error('this check never connects to a database');
  process.exit(1);
}

const worst = WORST_CASE_IMAGE_COST_USD + SESSION_ALLOWANCE_USD;
console.log(`image floor CAD for 10 credits: ${grossFloorCad(10, worst)}`);
console.log(`image floor CAD for 30 credits: ${grossFloorCad(30, worst)}`);
console.log(`image-only floor CAD for 10 credits: ${grossFloorCad(10, WORST_CASE_IMAGE_COST_USD)}`);
console.log(`image-only floor CAD for 30 credits: ${grossFloorCad(30, WORST_CASE_IMAGE_COST_USD)}`);

let failed = false;
for (const code of Object.keys(DECIDED_PACK_CENTS) as (keyof typeof DECIDED_PACK_CENTS)[]) {
  const cents = DECIDED_PACK_CENTS[code];
  const floor = PACK_FLOOR_CENTS[code];
  console.log(`${code}: decided ${cents} cents, floor ${floor} cents`);
  if (cents < floor) {
    failed = true;
  }
}
if (failed) {
  process.exit(1);
}
console.log('decided prices clear the floor. No database was contacted.');
