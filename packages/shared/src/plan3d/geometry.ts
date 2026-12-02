import type { RoomPlanInput } from './schema.ts';

export type PlanHole = { xM: number; yM: number; widthM: number; heightM: number };

export type PlanSurface = {
  id: string;
  kind: 'floor' | 'ceiling' | 'wall';
  wall?: 'N' | 'E' | 'S' | 'W';
  widthM: number;
  heightM: number;
  holes: PlanHole[];
};

export type RoomModel = { surfaces: PlanSurface[] };

export type RoomQuantities = {
  floorM2: number;
  ceilingM2: number;
  perimeterM: number;
  grossWallM2: number;
  netWallM2: number;
  volumeM3: number;
};

const M = 100;

export function buildRoomModel(plan: RoomPlanInput): RoomModel {
  const length = plan.lengthCm / M;
  const width = plan.widthCm / M;
  const height = plan.heightCm / M;
  const walls: Array<{ wall: 'N' | 'E' | 'S' | 'W'; widthM: number }> = [
    { wall: 'N', widthM: length },
    { wall: 'E', widthM: width },
    { wall: 'S', widthM: length },
    { wall: 'W', widthM: width },
  ];
  return {
    surfaces: [
      { id: 'floor', kind: 'floor', widthM: length, heightM: width, holes: [] },
      { id: 'ceiling', kind: 'ceiling', widthM: length, heightM: width, holes: [] },
      ...walls.map((wall) => ({
        id: `wall-${wall.wall}`,
        kind: 'wall' as const,
        wall: wall.wall,
        widthM: wall.widthM,
        heightM: height,
        holes: plan.openings
          .filter((opening) => opening.wall === wall.wall)
          .map((opening) => ({
            xM: opening.offsetCm / M,
            yM: opening.sillCm / M,
            widthM: opening.widthCm / M,
            heightM: opening.heightCm / M,
          })),
      })),
    ],
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function roomQuantities(model: RoomModel): RoomQuantities {
  const floor = model.surfaces.find((surface) => surface.kind === 'floor');
  const floorM2 = (floor?.widthM ?? 0) * (floor?.heightM ?? 0);
  const walls = model.surfaces.filter((surface) => surface.kind === 'wall');
  const gross = walls.reduce((sum, wall) => sum + wall.widthM * wall.heightM, 0);
  const openings = walls.reduce(
    (sum, wall) => sum + wall.holes.reduce((inner, hole) => inner + hole.widthM * hole.heightM, 0),
    0,
  );
  const perimeter = walls.reduce((sum, wall) => sum + wall.widthM, 0);
  const height = walls[0]?.heightM ?? 0;
  return {
    floorM2: round(floorM2),
    ceilingM2: round(floorM2),
    perimeterM: round(perimeter),
    grossWallM2: round(gross),
    netWallM2: round(gross - openings),
    volumeM3: round(floorM2 * height),
  };
}

export function formatArea(m2: number, locale: 'fr' | 'en'): { m2: string; ft2: string } {
  const tag = locale === 'fr' ? 'fr-CA' : 'en-CA';
  const feet = m2 * 10.7639104167;
  return {
    m2: new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(m2),
    ft2: new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(feet),
  };
}
