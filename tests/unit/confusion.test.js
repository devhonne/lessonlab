import { describe, expect, it } from 'vitest';
import { createBlock } from '../../shared/blocks.js';
import { attemptSignals, compareVersions, confusionScore, expectedSeconds, summarise } from '../../server/src/services/confusion.js';

const text = { ...createBlock('text'), heading: 'Hi', body: 'Short text' };
const question = { ...createBlock('blank'), sentence: 'Two plus two is ___', answers: ['4'] };
const blocks = [text, question];
const NOW = Date.parse('2026-01-10T00:00:00Z');
const old = '2026-01-01T00:00:00Z';

const attempt = (events, extra = {}) => ({
  lastSeenAt: old, completedAt: old, ...extra,
  events: events.map(([block, type, payload = {}], sequence) => ({ blockId: block.id, type, payload, sequence })),
});

describe('expected time', () => {
  it('uses 200 words a minute', () => {
    expect(expectedSeconds({ ...text, heading: '', body: 'word '.repeat(100) })).toBe(30);
  });
  it('never goes below 5 seconds', () => expect(expectedSeconds(text)).toBe(5));
  it('adds 20 seconds for a question', () => expect(expectedSeconds({ ...question, sentence: 'word '.repeat(10) })).toBe(23));
});

describe('signals', () => {
  it('uses only the first answer', () => {
    const signals = attemptSignals(blocks, attempt([[question, 'view'], [question, 'answer', { correct: false }], [question, 'answer', { correct: true }]]), NOW);
    expect(signals.get(question.id).wrong).toBe(true);
  });
  it('sorts events that arrived out of order', () => {
    const student = attempt([[question, 'view'], [question, 'answer', { correct: true }], [question, 'answer', { correct: false }]]);
    student.events.reverse();
    expect(attemptSignals(blocks, student, NOW).get(question.id).wrong).toBe(false);
  });
  it('spots a return to an earlier block', () => {
    const signals = attemptSignals(blocks, attempt([[text, 'view'], [question, 'view'], [text, 'view']]), NOW);
    expect(signals.get(text.id).revisit).toBe(true);
    expect(signals.get(question.id).revisit).toBe(false);
  });
  it('counts an exit only after 24 hours', () => {
    const events = [[text, 'view']];
    expect(attemptSignals(blocks, attempt(events, { completedAt: null }), NOW).get(text.id).exit).toBe(true);
    expect(attemptSignals(blocks, attempt(events, { completedAt: null, lastSeenAt: '2026-01-09T12:00:00Z' }), NOW).get(text.id).exit).toBe(false);
  });
});

describe('score', () => {
  it('matches a sum done by hand for a question', () => {
    // 0.4*(5/10) + 0.25*(2/10) + 0.2*(1/10) + 0.15*0 = 0.27
    expect(confusionScore(question, { wrong: 5, slow: 2, revisit: 1, exit: 0 }, 10)).toBe(27);
  });
  it('matches a sum done by hand for a text block', () => {
    // (0.25*(3/10) + 0.2*(3/10) + 0.15*0) / 0.6 = 0.225
    expect(confusionScore(text, { wrong: 0, slow: 3, revisit: 3, exit: 0 }, 10)).toBe(23);
  });
  it('stays between 0 and 100', () => {
    expect(confusionScore(text, { wrong: 0, slow: 5, revisit: 5, exit: 5 }, 5)).toBe(100);
    expect(confusionScore(text, { wrong: 0, slow: 0, revisit: 0, exit: 0 }, 5)).toBe(0);
  });
  it('gives no score below 5 students', () => {
    const four = Array.from({ length: 4 }, () => attempt([[text, 'view']]));
    expect(summarise(blocks, four, NOW)[0].score).toBeNull();
    expect(summarise(blocks, [...four, four[0]], NOW)[0].score).toBe(0);
  });
});

it('labels added, edited, unchanged and removed blocks', () => {
  const extra = { ...createBlock('text'), heading: 'New' };
  const reordered = Object.fromEntries(Object.entries(text).reverse());
  const row = (block, score = 10) => ({ block, score });
  const rows = compareVersions([row(text), row(question)], [row(reordered, 5), row(extra)]);
  expect(rows.map((r) => r.change)).toEqual(['unchanged', 'added', 'removed']);
  expect(compareVersions([row(text)], [row({ ...text, body: 'Other' })])[0].change).toBe('edited');
});
