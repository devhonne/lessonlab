import { expect, it } from 'vitest';
import { applyCommand, createStore } from '../../client/src/builder/store.js';

const lesson = { title: 'A', subject: 'Code', blocks: ['1', '2', '3'].map((id) => ({ id, heading: '' })) };
const ids = (value) => value.blocks.map((block) => block.id).join('');

it('moves blocks both ways and never changes the old lesson', () => {
  expect(ids(applyCommand(lesson, { type: 'move', id: '1', to: 2 }))).toBe('231');
  expect(ids(applyCommand(lesson, { type: 'move', id: '3', to: 0 }))).toBe('312');
  expect(applyCommand(lesson, { type: 'move', id: '1', to: -4 })).toBe(lesson);
  expect(ids(lesson)).toBe('123');
});

it('undoes and redoes', () => {
  const store = createStore(lesson);
  store.run({ type: 'remove', id: '2' });
  store.run({ type: 'move', id: '3', to: 0 });
  expect(ids(store.lesson)).toBe('31');
  store.undo(); store.undo(); store.undo();
  expect(store.lesson).toBe(lesson);
  store.redo(); store.redo();
  expect(ids(store.lesson)).toBe('31');
});

it('clears redo after a new edit', () => {
  const store = createStore(lesson);
  store.run({ type: 'remove', id: '1' });
  store.undo();
  store.run({ type: 'remove', id: '3' });
  expect(store.canRedo).toBe(false);
});

it('treats quick typing as one step and slow typing as two', () => {
  let time = 0;
  const store = createStore(lesson, { now: () => time });
  const type = (heading) => store.run({ type: 'update', id: '1', changes: { heading } }, '1:heading');
  type('H'); time = 200; type('He'); time = 5000; type('Hey');
  store.undo();
  expect(store.lesson.blocks[0].heading).toBe('He');
  store.undo();
  expect(store.lesson.blocks[0].heading).toBe('');
});

it('keeps at least 50 steps', () => {
  const store = createStore(lesson);
  for (let i = 0; i < 60; i += 1) store.run({ type: 'details', changes: { title: String(i) } });
  for (let i = 0; i < 60; i += 1) store.undo();
  expect(store.lesson.title).toBe('A');
});
