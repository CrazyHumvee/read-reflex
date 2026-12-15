import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const band = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const pool = z.enum(['practice', 'assessment']);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'IDs use lowercase letters, digits and dashes');

const base = {
  id,
  revision: z.number().int().positive(),
  band,
  pool,
  topic: z.string().min(1),
  locale: z.literal('en-CA'),
  source: z.enum(['original', 'licensed']),
  attribution: z.string().optional()
};

export const questionSchema = z.object({
  id,
  prompt: z.string().min(3),
  choices: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).min(2).max(4),
  correctChoiceId: z.string().min(1),
  explanation: z.string().min(1),
  type: z.enum(['detail', 'main-idea', 'inference', 'instruction', 'negation', 'condition', 'sequence', 'cause'])
});

export const recognitionSchema = z.object({
  ...base,
  kind: z.literal('recognition'),
  text: z.string().min(1),
  subtype: z.enum(['word', 'phrase'])
});

export const passageSchema = z.object({
  ...base,
  kind: z.literal('passage'),
  title: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1),
  wordCount: z.number().int().positive(),
  wordTokens: z.array(z.string().min(1)),
  questions: z.array(questionSchema).min(2).max(3),
  comparableFormGroup: z.string().optional()
});

export const sentenceSchema = z.object({
  ...base,
  kind: z.literal('sentence'),
  text: z.string().min(1),
  wordCount: z.number().int().positive(),
  question: questionSchema
});

const placement = z.enum(['top', 'bottom', 'center', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'banner', 'caption', 'toast']);

export const functionalSchema = z.object({
  ...base,
  kind: z.literal('functional'),
  templateId: z.string().min(1),
  objective: z.string().min(1),
  scene: z.object({
    theme: z.enum(['facility', 'arena', 'phone', 'snow', 'sandbox', 'creature', 'rink', 'field', 'trail', 'meme']),
    title: z.string(),
    art: z.array(z.string()),
    hud: z.array(z.object({ label: z.string(), value: z.string() })),
    texts: z.array(z.object({ id: z.string(), text: z.string().min(1), placement, role: z.enum(['instruction', 'distractor', 'label']) })),
    layout: z.enum(['row', 'grid', 'list', 'dpad', 'dialog', 'switches', 'keypad'])
  }),
  controls: z.array(z.object({ id: z.string(), label: z.string().min(1), action: z.enum(['tap', 'hold']), icon: z.string().optional(), tone: z.string().optional() })).min(2),
  requiredSequence: z.array(z.object({ controlId: z.string(), minHoldMs: z.number().int().positive().max(5000).optional(), group: z.number().int().min(0).optional() })).min(1),
  orderMatters: z.boolean(),
  neutralControlIds: z.array(z.string()),
  hints: z.tuple([z.string().min(1), z.string().min(1)]),
  explanation: z.string().min(1)
});

export const packSchema = z.object({
  packId: z.string().min(1),
  schemaVersion: z.literal(SCHEMA_VERSION),
  packVersion: z.string().min(1),
  recognition: z.array(recognitionSchema),
  passages: z.array(passageSchema),
  sentences: z.array(sentenceSchema),
  functional: z.array(functionalSchema)
});
