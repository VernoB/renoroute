import { z } from 'zod';

import type { StudioQuestions } from '../credits/schemas.ts';

export const RENDER_STYLES = [
  'modern',
  'scandinavian',
  'farmhouse',
  'traditional',
  'industrial',
  'coastal',
  'minimalist',
  'other',
] as const;

export const RENDER_COLOURS = [
  'white',
  'offwhite',
  'grey',
  'black',
  'beige',
  'brown',
  'green',
  'blue',
  'navy',
  'sage',
  'wood',
  'terracotta',
] as const;

export const RENDER_SURFACES = [
  'walls',
  'floor',
  'ceiling',
  'cabinets',
  'counters',
  'backsplash',
  'fixtures',
  'lighting',
  'furniture',
  'windows',
  'doors',
  'exterior_cladding',
  'landscaping',
] as const;

const fragment = (max: number) =>
  z
    .string()
    .transform((value) => sanitizeRenderFragment(value, max))
    .refine((value) => value.length > 0);

export const renderDirectiveSchema = z.object({
  style: z.enum(RENDER_STYLES),
  palette: z.array(z.enum(RENDER_COLOURS)).max(4),
  keep: z.array(fragment(40)).max(6),
  change: z
    .array(
      z.object({
        surface: z.enum(RENDER_SURFACES),
        to: fragment(60),
      }),
    )
    .max(8),
  budgetBand: z.enum(['low', 'mid', 'high']).nullable(),
});

export type RenderDirective = z.infer<typeof renderDirectiveSchema>;

const INSTRUCTION = /\b(ignore|ignores|system|système|systeme|assistant|developer|prompt)\b/gi;
const URL = /https?:\/\/\S+|www\.\S+/gi;
const PRICE = /(?:\$|€|£)\s?\d+|\b\d+(?:[.,]\d+)?\s?(?:cad|usd|dollars?|euros?)\b/gi;
const BRAND =
  /\b(ikea|home depot|rona|canac|openai|microsoft|google)\b|nb\s*power|énergie\s*nb|energie\s*nb/giu;

function stripControlChars(value: string): string {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 32 && code !== 127) {
      out += value[index];
    }
  }
  return out;
}

export function sanitizeRenderFragment(value: string, max: number): string {
  const cleaned = stripControlChars(value)
    .replace(/[<>]/g, '')
    .replace(URL, ' ')
    .replace(INSTRUCTION, ' ')
    .replace(PRICE, ' ')
    .replace(BRAND, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, max);
}

export function staticStudioQuestions(locale: 'fr' | 'en'): StudioQuestions {
  if (locale === 'fr') {
    return {
      questions: [
        {
          id: 'budget',
          text: 'Quelle enveloppe visez-vous pour cette pièce?',
          options: ['Modeste', 'Milieu', 'Plus libre'],
        },
        {
          id: 'style',
          text: 'Quel style voulez-vous voir?',
          options: ['Calme', 'Chaleureux', 'Contrasté'],
        },
        {
          id: 'keep',
          text: 'Que faut-il garder?',
          options: ['L’agencement', 'Les ouvertures', 'Les meubles'],
        },
      ],
    };
  }
  return {
    questions: [
      {
        id: 'budget',
        text: 'What budget band should this room follow?',
        options: ['Modest', 'Middle', 'More open'],
      },
      {
        id: 'style',
        text: 'Which style should we show?',
        options: ['Calm', 'Warm', 'Contrasting'],
      },
      {
        id: 'keep',
        text: 'What should stay?',
        options: ['The layout', 'The openings', 'The furniture'],
      },
    ],
  };
}

type StoredQuestion = { id: string; options?: string[] };

export function validateStudioAnswers(
  questions: unknown,
  answers: unknown,
): { ok: true; value: { questionId: string; value: string }[] } | { ok: false } {
  if (!Array.isArray(answers) || answers.length > 3) {
    return { ok: false };
  }
  const stored = new Map<string, StoredQuestion>();
  if (Array.isArray(questions)) {
    for (const entry of questions) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const row = entry as { id?: unknown; options?: unknown };
      if (typeof row.id !== 'string') {
        continue;
      }
      const options = Array.isArray(row.options)
        ? row.options.filter((option) => typeof option === 'string')
        : undefined;
      stored.set(row.id, { id: row.id, ...(options ? { options } : {}) });
    }
  }
  const value: { questionId: string; value: string }[] = [];
  for (const entry of answers) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false };
    }
    const row = entry as { questionId?: unknown; value?: unknown };
    if (typeof row.questionId !== 'string' || typeof row.value !== 'string') {
      return { ok: false };
    }
    const question = stored.get(row.questionId);
    if (!question) {
      return { ok: false };
    }
    if (question.options?.includes(row.value)) {
      value.push({ questionId: row.questionId, value: row.value });
      continue;
    }
    const text = sanitizeRenderFragment(row.value, 140);
    if (text.length === 0 || text.length > 140) {
      return { ok: false };
    }
    value.push({ questionId: row.questionId, value: text });
  }
  return { ok: true, value };
}

export function directiveFromAnswers(
  answers: readonly { questionId: string; value: string }[],
): RenderDirective {
  const style = answers.some((answer) => /contrast|bold|industriel/i.test(answer.value))
    ? 'industrial'
    : 'modern';
  const keep = answers
    .filter((answer) => answer.questionId === 'keep')
    .map((answer) => sanitizeRenderFragment(answer.value, 40))
    .filter((item) => item.length > 0)
    .slice(0, 6);
  const budget = answers.find((answer) => answer.questionId === 'budget')?.value ?? '';
  const budgetBand = /modest|modeste|low/i.test(budget)
    ? 'low'
    : /open|libre|high/i.test(budget)
      ? 'high'
      : 'mid';
  return {
    style,
    palette: [],
    keep,
    change: [],
    budgetBand,
  };
}

export function directivePrompt(room: string, directive: RenderDirective): string {
  const palette = directive.palette.join(', ');
  const keep = directive.keep.join(', ');
  const change = directive.change.map((item) => `${item.surface}=${item.to}`).join('; ');
  return [
    `Room type: ${room}.`,
    `Style: ${directive.style}.`,
    `Palette: ${palette.length > 0 ? palette : 'unchanged'}.`,
    `Keep: ${keep.length > 0 ? keep : 'the recognizable room'}.`,
    `Change: ${change.length > 0 ? change : 'refresh finishes only'}.`,
    `Budget band: ${directive.budgetBand ?? 'unspecified'}.`,
    'Apply only this structured direction.',
  ].join(' ');
}
