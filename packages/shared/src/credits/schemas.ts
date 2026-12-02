import { z } from 'zod';

import { CREDIT_PACK_CODES, CREDIT_TRANSACTION_KINDS } from './codes.ts';

export const creditProductSchema = z.object({
  productCode: z.enum(CREDIT_PACK_CODES),
  credits: z.number().int().positive(),
  amountCents: z.number().int().positive().nullable(),
  currency: z.literal('cad'),
  isActive: z.boolean(),
});

export type CreditProduct = z.infer<typeof creditProductSchema>;

export const creditBalanceSchema = z.object({
  ownerId: z.string().uuid(),
  balance: z.number().int().nonnegative(),
});

export const creditTransactionSchema = z
  .object({
    id: z.string().uuid(),
    ownerId: z.string().uuid().nullable(),
    delta: z.number().int(),
    kind: z.enum(CREDIT_TRANSACTION_KINDS),
    idempotencyKey: z.string().min(1).max(200),
    createdAt: z.string(),
    metadata: z
      .object({
        shortfall: z.number().int().optional(),
      })
      .optional(),
  })
  .superRefine((row, ctx) => {
    const revoke = row.kind === 'pack_revoke' || row.kind === 'plan_revoke';
    if (row.delta === 0 && (!revoke || (row.metadata?.shortfall ?? 0) <= 0)) {
      ctx.addIssue({ code: 'custom', message: 'zero_delta' });
    }
  });

export type CreditTransaction = z.infer<typeof creditTransactionSchema>;

export const STUDIO_ROOMS = [
  'kitchen',
  'bathroom',
  'living_room',
  'bedroom',
  'exterior',
  'other',
] as const;

export type StudioRoom = (typeof STUDIO_ROOMS)[number];

export const studioQuestionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  text: z.string().trim().min(1).max(140),
  options: z.array(z.string().trim().min(1).max(40)).min(2).max(5).optional(),
});

export const studioQuestionsSchema = z.object({
  questions: z.array(studioQuestionSchema).min(2).max(3),
});

export type StudioQuestions = z.infer<typeof studioQuestionsSchema>;

const HEX = /^#[0-9A-Fa-f]{6}$/;

export const configuratorOptionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.object({
    fr: z.string().trim().min(1),
    en: z.string().trim().min(1),
  }),
  hex: z.string().regex(HEX),
  note: z
    .object({
      fr: z.string().trim().min(1),
      en: z.string().trim().min(1),
    })
    .optional(),
});

export const configuratorSurfaceSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.object({
    fr: z.string().trim().min(1),
    en: z.string().trim().min(1),
  }),
  options: z.array(configuratorOptionSchema).min(1),
});

export const configuratorRoomSchema = z.object({
  id: z.enum(['kitchen', 'bathroom', 'living_room', 'bedroom', 'exterior']),
  label: z.object({
    fr: z.string().trim().min(1),
    en: z.string().trim().min(1),
  }),
  surfaces: z.array(configuratorSurfaceSchema).min(1),
});

export const configuratorCatalogSchema = z.array(configuratorRoomSchema).min(1);

export type ConfiguratorCatalog = z.infer<typeof configuratorCatalogSchema>;
export type ConfiguratorOption = z.infer<typeof configuratorOptionSchema>;

export function parseConfiguratorCatalog(
  value: unknown,
): { ok: true; value: ConfiguratorCatalog } | { ok: false } {
  const parsed = configuratorCatalogSchema.safeParse(value);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
}
