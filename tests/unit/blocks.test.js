import { afterEach, describe, expect, it, vi } from 'vitest';
import { BLOCK_NAMES, checkAnswer, copyBlock, createBlock, publishProblems, youtubeId } from '../../shared/blocks.js';
import { blockSchema } from '../../shared/schemas.js';

afterEach(() => vi.unstubAllGlobals());

describe('answers', () => {
  it('ignores capitals and extra spaces in a blank', () => {
    const block = { ...createBlock('blank'), answers: ['closure scope'] };
    expect(checkAnswer(block, '  Closure   SCOPE ')).toBe(true);
    expect(checkAnswer(block, 'loop')).toBe(false);
  });
  it('needs the exact order', () => {
    const block = createBlock('order');
    const ids = block.items.map((item) => item.id);
    expect(checkAnswer(block, ids)).toBe(true);
    expect(checkAnswer(block, [...ids].reverse())).toBe(false);
    expect(checkAnswer(block, ids.slice(0, 2))).toBe(false);
  });
  it('needs every code test to pass', () => {
    expect(checkAnswer(createBlock('code'), { passed: 2, total: 2 })).toBe(true);
    expect(checkAnswer(createBlock('code'), { passed: 0, total: 0 })).toBe(false);
  });
});

it.each(Object.keys(BLOCK_NAMES))('a new %s block is a valid draft but not ready to publish', (type) => {
  const block = createBlock(type);
  expect(blockSchema.safeParse(block).success).toBe(true);
  expect(publishProblems({ title: 'Test', blocks: [block] }).length).toBeGreaterThan(0);
});

it('keeps the correct answer when a block is copied', () => {
  const block = createBlock('choice');
  block.correct = block.options[1].id;
  const copy = copyBlock(block);
  expect(copy.id).not.toBe(block.id);
  expect(copy.correct).toBe(copy.options[1].id);
  expect(copy.correct).not.toBe(block.correct);
});

it('asks for alt text on images', () => {
  const block = { ...createBlock('text'), heading: 'A', image: { url: 'https://example.com/a.png', alt: '' } };
  expect(publishProblems({ title: 'T', blocks: [block] })[0].message).toMatch(/Describe the image/);
});

it('reads YouTube links and rejects lookalikes', () => {
  expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  expect(youtubeId('https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ')).toBeNull();
});

it('still makes valid ids on plain http pages', () => {
  const real = globalThis.crypto;
  vi.stubGlobal('crypto', { getRandomValues: (bytes) => real.getRandomValues(bytes) });
  const [first, second] = [createBlock('text'), createBlock('text')];
  expect(blockSchema.safeParse(first).success).toBe(true);
  expect(first.id).not.toBe(second.id);
});
