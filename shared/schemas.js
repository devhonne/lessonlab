import { z } from 'zod';
import { SUBJECTS } from './blocks.js';

const short = z.string().max(300);
const long = z.string().max(5000);
const id = z.uuid();
const item = z.strictObject({ id, text: short });

// Drafts may be unfinished, so empty text is allowed here.
// publishProblems() in blocks.js decides whether a lesson is ready.
export const blockSchema = z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('text'), heading: short, body: long, image: z.strictObject({ url: z.string().max(1000), alt: short }) }),
  z.strictObject({ id, type: z.literal('video'), title: short, url: z.string().max(1000), transcript: long, seconds: z.number().int().min(1).max(7200) }),
  z.strictObject({ id, type: z.literal('choice'), question: short, options: z.array(item).min(2).max(5), correct: z.string().max(36), explanation: long }),
  z.strictObject({ id, type: z.literal('blank'), sentence: short, answers: z.array(short).max(10), explanation: long }),
  z.strictObject({ id, type: z.literal('order'), question: short, items: z.array(item).min(3).max(6), explanation: long }),
  z.strictObject({ id, type: z.literal('code'), question: long, starter: long, tests: z.array(z.strictObject({ call: short, expected: short })).max(5), explanation: long }),
]);

const blocks = z.array(blockSchema).max(60).refine(
  (list) => new Set(list.map((block) => block.id)).size === list.length,
  'Block ids must be unique',
);

export const lessonSchema = z.strictObject({
  title: z.string().max(120),
  subject: z.enum(SUBJECTS),
  blocks: blocks.default([]),
});

export const saveSchema = lessonSchema.extend({ blocks, revision: z.number().int().min(1) });

export const signupSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(200).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(200),
});

export const loginSchema = signupSchema.omit({ name: true }).extend({ password: z.string().max(200) });

export const attemptSchema = z.strictObject({
  versionId: id,
  nickname: z.string().trim().min(1).max(40),
});

const eventBase = { id, blockId: id, sequence: z.number().int().min(0), clientTime: z.iso.datetime() };
const codeResult = z.strictObject({ passed: z.number().int().min(0).max(5), total: z.number().int().min(1).max(5) });

export const eventSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...eventBase, type: z.literal('view'), payload: z.strictObject({}) }),
  z.strictObject({ ...eventBase, type: z.literal('active_time'), payload: z.strictObject({ seconds: z.number().min(0).max(60) }) }),
  z.strictObject({ ...eventBase, type: z.literal('answer'), payload: z.strictObject({ answer: z.union([z.string().max(300), z.array(id).max(6), codeResult]) }) }),
  z.strictObject({ ...eventBase, type: z.literal('complete'), payload: z.strictObject({}) }),
]);

export const eventsSchema = z.strictObject({ events: z.array(eventSchema).min(1).max(100) });
