import { describe, expect, it, vi } from 'vitest';
import { createAutosave } from '../../client/src/builder/autosave.js';
import { createClock } from '../../client/src/learn/clock.js';
import { createSync } from '../../client/src/learn/sync.js';
import { retryDelay } from '../../client/src/shared/retry.js';

const fakeStorage = (count) => {
  let events = Array.from({ length: count }, (_, sequence) => ({ id: `e${sequence}`, attemptId: 'a', sequence }));
  let attempt = { id: 'a', token: 't', registered: false };
  return {
    nextEvents: async (limit) => events.slice(0, limit),
    loadAttempt: async () => attempt,
    saveAttempt: async (value) => { attempt = value; },
    removeEvents: async (ids) => { events = events.filter((event) => !ids.includes(event.id)); },
    get left() { return events.length; },
  };
};
const accept = async (path, { body }) => (path.endsWith('/events') ? { saved: body.events.map((event) => event.id) } : null);

it('waits longer after each failure, up to a minute', () => {
  expect([1, 2, 3, 10].map((n) => retryDelay(n, () => 1))).toEqual([1000, 2000, 4000, 60000]);
  expect(retryDelay(1, () => 0)).toBe(750);
});

describe('sync', () => {
  it('sends 250 events in three batches and registers once', async () => {
    const storage = fakeStorage(250);
    const send = vi.fn(accept);
    await createSync({ storage, send, onStatus() {}, isOnline: () => true }).sync();
    expect(storage.left).toBe(0);
    expect(send.mock.calls.map(([path]) => path)).toEqual(['/attempts/a', ...Array(3).fill('/attempts/a/events')]);
  });
  it('keeps events when the server fails, then tries again', async () => {
    const storage = fakeStorage(2);
    let retry;
    const send = vi.fn(accept).mockRejectedValueOnce({ status: 503 });
    const { sync } = createSync({ storage, send, onStatus() {}, isOnline: () => true, setTimer: (work) => { retry = work; } });
    await sync();
    expect(storage.left).toBe(2);
    await retry();
    expect(storage.left).toBe(0);
  });
  it('does not retry forever when the server refuses the data', async () => {
    const storage = fakeStorage(1);
    const setTimer = vi.fn();
    const status = vi.fn();
    await createSync({ storage, send: async () => { throw { status: 400 }; }, onStatus: status, isOnline: () => true, setTimer }).sync();
    expect(storage.left).toBe(1);
    expect(setTimer).not.toHaveBeenCalled();
    expect(status).toHaveBeenLastCalledWith('blocked');
  });
  it('sends nothing while offline', async () => {
    const send = vi.fn();
    await createSync({ storage: fakeStorage(1), send, onStatus() {}, isOnline: () => false }).sync();
    expect(send).not.toHaveBeenCalled();
  });
});

it('stops the clock after a minute without activity', () => {
  vi.useFakeTimers();
  let total = 0;
  const clock = createClock({ onTime: (seconds) => { total += seconds; }, now: () => Date.now() });
  clock.active();
  vi.advanceTimersByTime(10 * 60_000);
  expect(total).toBeCloseTo(60, 0);
  clock.setPlaying(true);
  vi.advanceTimersByTime(5 * 60_000);
  clock.stop();
  expect(total).toBeCloseTo(360, 0);
  vi.useRealTimers();
});

describe('autosave', () => {
  const setup = (send) => {
    let lesson = { title: 'A', subject: 'Code', blocks: [] };
    const onConflict = vi.fn();
    const autosave = createAutosave({ id: '1', revision: 1, getLesson: () => lesson, onStatus() {}, onConflict, send });
    return { autosave, onConflict, change: (title) => { lesson = { ...lesson, title }; } };
  };
  it('saves changes made during a save with the new revision', async () => {
    const sent = [];
    const { autosave, change } = setup(async (_path, { body }) => {
      sent.push([body.title, body.revision]);
      if (sent.length === 1) change('C');
      return { revision: body.revision + 1 };
    });
    change('B');
    expect(await autosave.saveNow()).toBe(true);
    expect(sent).toEqual([['B', 1], ['C', 2]]);
    expect(autosave.dirty).toBe(false);
  });
  it('stops and asks when someone else saved first', async () => {
    const send = vi.fn(async () => { throw { status: 409 }; });
    const { autosave, change, onConflict } = setup(send);
    change('B');
    expect(await autosave.saveNow()).toBe(false);
    await autosave.saveNow();
    expect(send).toHaveBeenCalledTimes(1);
    expect(onConflict).toHaveBeenCalledTimes(1);
  });
});
