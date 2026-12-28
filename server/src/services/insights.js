import { notFound } from '../errors.js';
import { getLesson } from './lessons.js';
import { summarise } from './confusion.js';

export async function getInsights(db, ownerId, lessonId, number) {
  const lesson = await getLesson(db, ownerId, lessonId);
  const { rows: versions } = await db.query(
    'SELECT id, number, content, published_at AS "publishedAt" FROM lesson_versions WHERE lesson_id = $1 ORDER BY number DESC',
    [lessonId],
  );
  const base = { title: lesson.title, subject: lesson.subject, versions: versions.map(({ number: n, publishedAt }) => ({ number: n, publishedAt })) };
  if (versions.length === 0) return { ...base, version: null, blocks: [], started: 0, finished: 0, sample: false };

  const version = number === undefined ? versions[0] : versions.find((item) => item.number === number);
  if (!version) throw notFound();

  const { rows: attempts } = await db.query(
    'SELECT id, last_seen_at AS "lastSeenAt", completed_at AS "completedAt", is_sample AS sample FROM attempts WHERE version_id = $1',
    [version.id],
  );
  const { rows: events } = await db.query(
    `SELECT e.attempt_id AS "attemptId", e.block_id AS "blockId", e.sequence, e.type, e.payload
     FROM events e JOIN attempts a ON a.id = e.attempt_id WHERE a.version_id = $1`,
    [version.id],
  );
  const byAttempt = Map.groupBy(events, (event) => event.attemptId);
  const withEvents = attempts.map((attempt) => ({ ...attempt, events: byAttempt.get(attempt.id) ?? [] }));

  return {
    ...base,
    version: version.number,
    started: attempts.length,
    finished: attempts.filter((attempt) => attempt.completedAt).length,
    sample: attempts.some((attempt) => attempt.sample),
    blocks: summarise(version.content.blocks, withEvents),
  };
}
