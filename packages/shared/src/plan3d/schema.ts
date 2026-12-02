import { z } from 'zod';

export const PLAN3D_WALLS = ['N', 'E', 'S', 'W'] as const;

export const roomOpeningSchema = z.object({
  kind: z.enum(['door', 'window']),
  wall: z.enum(PLAN3D_WALLS),
  offsetCm: z.number().positive(),
  widthCm: z.number().positive(),
  heightCm: z.number().positive(),
  sillCm: z.number().nonnegative(),
});

export const roomPlanSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().max(80).nullable().optional(),
    lengthCm: z.number().int().min(150).max(2000),
    widthCm: z.number().int().min(150).max(2000),
    heightCm: z.number().int().min(200).max(400),
    openings: z.array(roomOpeningSchema).max(12),
    materials: z.record(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).default({}),
  })
  .superRefine((plan, ctx) => {
    const wallLength = (wall: 'N' | 'E' | 'S' | 'W') =>
      wall === 'N' || wall === 'S' ? plan.lengthCm : plan.widthCm;
    const spans = new Map<string, Array<[number, number]>>();
    plan.openings.forEach((opening, index) => {
      const length = wallLength(opening.wall);
      if (opening.offsetCm + opening.widthCm > length) {
        ctx.addIssue({ code: 'custom', path: ['openings', index], message: 'opening_overflow' });
      }
      if (opening.sillCm + opening.heightCm > plan.heightCm) {
        ctx.addIssue({ code: 'custom', path: ['openings', index], message: 'opening_height' });
      }
      const span: [number, number] = [opening.offsetCm, opening.offsetCm + opening.widthCm];
      const existing = spans.get(opening.wall) ?? [];
      if (existing.some(([start, end]) => span[0] < end && start < span[1])) {
        ctx.addIssue({ code: 'custom', path: ['openings', index], message: 'opening_overlap' });
      }
      existing.push(span);
      spans.set(opening.wall, existing);
    });
  });

export type RoomPlanInput = z.infer<typeof roomPlanSchema>;

export function parseRoomPlan(value: unknown): { ok: true; value: RoomPlanInput } | { ok: false } {
  const parsed = roomPlanSchema.safeParse(value);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
}

const CM_PER_INCH = 2.54;

export function feetInchesToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * CM_PER_INCH);
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
