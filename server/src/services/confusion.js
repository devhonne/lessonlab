import { isQuestion } from '../../../shared/blocks.js';

// A starting guess, not research. Change the numbers here to tune the score.
export const WEIGHTS = { wrong: 0.4, slow: 0.25, revisit: 0.2, exit: 0.15 };
export const MIN_STUDENTS = 5;
const WORDS_PER_MINUTE = 200;
const EXIT_AFTER_MS = 24 * 60 * 60 * 1000;

const words = (...texts) => texts.join(' ').split(/\s+/).filter(Boolean).length;

export function expectedSeconds(block) {
  const reading = (count) => (count / WORDS_PER_MINUTE) * 60;
  let seconds;
  switch (block.type) {
    case 'text': seconds = reading(words(block.heading, block.body)); break;
    case 'video': seconds = block.seconds; break;
    case 'choice': seconds = reading(words(block.question, ...block.options.map((o) => o.text))) + 20; break;
    case 'order': seconds = reading(words(block.question, ...block.items.map((i) => i.text))) + 20; break;
    case 'blank': seconds = reading(words(block.sentence)) + 20; break;
    case 'code': seconds = reading(words(block.question, block.starter)) + 90; break;
  }
  return Math.max(5, Math.round(seconds));
}

// Turns one student's events into yes/no signals for each block they reached.
export function attemptSignals(blocks, attempt, now) {
  const position = new Map(blocks.map((block, index) => [block.id, index]));
  const signals = new Map();
  let furthest = -1;
  let lastViewed = null;
  const events = [...attempt.events].sort((a, b) => a.sequence - b.sequence);

  for (const event of events) {
    const index = position.get(event.blockId);
    if (index === undefined) continue;
    if (event.type === 'view') {
      if (!signals.has(event.blockId)) signals.set(event.blockId, { seconds: 0, wrong: false, revisit: false, exit: false });
      if (index < furthest) signals.get(event.blockId).revisit = true;
      furthest = Math.max(furthest, index);
      lastViewed = event.blockId;
    }
    const signal = signals.get(event.blockId);
    if (!signal) continue;
    if (event.type === 'active_time') signal.seconds += event.payload.seconds;
    if (event.type === 'answer' && signal.answered === undefined) {
      signal.answered = true;
      signal.wrong = !event.payload.correct;
    }
  }

  const inactive = now - new Date(attempt.lastSeenAt) > EXIT_AFTER_MS;
  if (lastViewed && !attempt.completedAt && inactive) signals.get(lastViewed).exit = true;
  return signals;
}

export function confusionScore(block, counts, reached) {
  const names = Object.keys(WEIGHTS).filter((name) => name !== 'wrong' || isQuestion(block));
  const totalWeight = names.reduce((sum, name) => sum + WEIGHTS[name], 0);
  const weighted = names.reduce((sum, name) => sum + WEIGHTS[name] * (counts[name] / reached), 0);
  return Math.round((100 * weighted) / totalWeight);
}

function describe(counts, reached, expected) {
  const reasons = [];
  if (counts.wrong) reasons.push(`${counts.wrong} of ${reached} students answered wrongly at first`);
  if (counts.slow) reasons.push(`${counts.slow} of ${reached} took more than twice the expected ${expected} seconds`);
  if (counts.revisit) reasons.push(`${counts.revisit} of ${reached} came back to it after moving on`);
  if (counts.exit) reasons.push(`${counts.exit} of ${reached} stopped here and did not finish`);
  return reasons;
}

export function summarise(blocks, attempts, now = Date.now()) {
  const perAttempt = attempts.map((attempt) => attemptSignals(blocks, attempt, now));
  return blocks.map((block) => {
    const expected = expectedSeconds(block);
    const students = perAttempt.map((signals) => signals.get(block.id)).filter(Boolean);
    const count = (test) => students.filter(test).length;
    const counts = {
      wrong: count((s) => s.wrong),
      slow: count((s) => s.seconds > expected * 2),
      revisit: count((s) => s.revisit),
      exit: count((s) => s.exit),
    };
    const reached = students.length;
    const enough = reached >= MIN_STUDENTS;
    return {
      block,
      reached,
      expected,
      counts,
      score: enough ? confusionScore(block, counts, reached) : null,
      reasons: enough ? describe(counts, reached, expected) : [],
    };
  });
}

export function compareVersions(before, after) {
  const old = new Map(before.map((row) => [row.block.id, row]));
  const rows = after.map((row) => {
    const previous = old.get(row.block.id);
    old.delete(row.block.id);
    let change = 'added';
    if (previous) change = sameContent(previous.block, row.block) ? 'unchanged' : 'edited';
    return { block: row.block, change, before: previous?.score ?? null, after: row.score };
  });
  const removed = [...old.values()].map((row) => ({ block: row.block, change: 'removed', before: row.score, after: null }));
  return [...rows, ...removed];
}

// PostgreSQL does not keep the order of keys in JSONB, so sort them first.
function sameContent(a, b) {
  const sorted = (value) => JSON.stringify(value, (_key, item) => (
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([x], [y]) => x.localeCompare(y)))
      : item));
  return sorted(a) === sorted(b);
}
