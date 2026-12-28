import { retryDelay } from '../shared/retry.js';

const BATCH = 100;

// Sends saved events to the server. They are deleted from the device only
// after the server confirms them. Sending one twice is safe.
export function createSync({ storage, send, onStatus, isOnline = () => navigator.onLine, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let running = null;
  let again = false;
  let failures = 0;
  let timer;

  async function sendAll() {
    for (;;) {
      const events = await storage.nextEvents(BATCH);
      if (!events.length) return;
      const attempt = await storage.loadAttempt(events[0].attemptId);
      if (!attempt.registered) {
        await send(`/attempts/${attempt.id}`, { method: 'PUT', token: attempt.token, body: { versionId: attempt.versionId, nickname: attempt.nickname } });
        await storage.saveAttempt({ ...attempt, registered: true });
      }
      const body = { events: events.map(({ attemptId: _attemptId, ...event }) => event) };
      const { saved } = await send(`/attempts/${attempt.id}/events`, { method: 'POST', token: attempt.token, body });
      await storage.removeEvents(saved);
    }
  }

  async function work() {
    clearTimer(timer);
    do {
      again = false;
      if (!isOnline()) { onStatus('offline'); return; }
      try {
        await sendAll();
        failures = 0;
        onStatus('synced');
      } catch (error) {
        const temporary = !error.status || error.status >= 500 || error.status === 429;
        if (!temporary) { onStatus('blocked'); return; }
        failures += 1;
        onStatus('offline');
        timer = setTimer(sync, retryDelay(failures));
        return;
      }
    } while (again);
  }

  function sync() {
    again = true;
    running ??= work().finally(() => { running = null; });
    return running;
  }
  return { sync };
}
