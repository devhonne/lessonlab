import { api } from '../shared/api.js';
import { retryDelay } from '../shared/retry.js';

const WAIT = 800;

// Saves shortly after the last change. Only one save runs at a time, and each
// one says which revision it started from.
export function createAutosave({ id, revision, getLesson, onStatus, onConflict, send = api }) {
  let saved = getLesson();
  let timer = null;
  let running = null;
  let failures = 0;
  let stopped = false;

  const schedule = (delay) => { clearTimeout(timer); timer = setTimeout(save, delay); };

  function save() {
    clearTimeout(timer);
    running ??= work().finally(() => { running = null; });
    return running;
  }

  async function work() {
    while (!stopped && getLesson() !== saved) {
      const sending = getLesson();
      onStatus('Saving');
      try {
        const { title, subject, blocks } = sending;
        const result = await send(`/lessons/${id}`, { method: 'PATCH', body: { title, subject, blocks, revision } });
        revision = result.revision;
        saved = sending;
        failures = 0;
      } catch (error) {
        if (error.status === 409) { stopped = true; onStatus('Not saved'); onConflict(); return false; }
        if (error.status >= 400 && error.status < 500 && error.status !== 429) { onStatus(`Not saved: ${error.message}`); return false; }
        failures += 1;
        onStatus('Not saved, retrying');
        schedule(retryDelay(failures));
        return false;
      }
    }
    if (!stopped) onStatus('Saved');
    return !stopped;
  }

  return {
    changed() { if (!stopped) { onStatus('Saving'); schedule(WAIT); } },
    async saveNow() {
      if (running) await running;
      return save();
    },
    get dirty() { return getLesson() !== saved; },
    stop() { stopped = true; clearTimeout(timer); },
  };
}
