const IDLE = 60_000;
const CHUNK = 15_000;

// Counts time only while the tab is visible and the student did something in
// the last minute. Time is sent in small pieces so little is lost on a crash.
export function createClock({ onTime, now = () => performance.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  let startedAt = null;
  let idleTimer;
  let chunkTimer;
  let playing = false;

  function flush() {
    if (startedAt === null) return;
    const time = now();
    const seconds = Math.min(60, (time - startedAt) / 1000);
    startedAt = time;
    if (seconds >= 0.2) onTime(Math.round(seconds * 10) / 10);
  }
  function nextChunk() {
    chunkTimer = setTimer(() => { flush(); nextChunk(); }, CHUNK);
  }
  function stop() {
    flush();
    startedAt = null;
    clearTimer(idleTimer);
    clearTimer(chunkTimer);
  }
  function active() {
    if (startedAt === null) { startedAt = now(); nextChunk(); }
    clearTimer(idleTimer);
    if (!playing) idleTimer = setTimer(stop, IDLE);
  }
  return { active, flush, stop, setPlaying(value) { playing = value; active(); } };
}
