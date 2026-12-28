import { randomInt } from 'node:crypto';
import { copyBlock, publishProblems } from '../../../shared/blocks.js';
import { HttpError, notFound } from '../errors.js';

// No 0/O or 1/I, because students type these codes by hand.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const joinCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

const COLUMNS = `l.id, l.title, l.subject, l.join_code AS "joinCode", l.draft AS blocks, l.revision,
  l.updated_at AS "updatedAt",
  (SELECT max(number) FROM lesson_versions v WHERE v.lesson_id = l.id) AS "publishedVersion"`;

export async function listLessons(db, ownerId) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM lessons l WHERE owner_id = $1 ORDER BY updated_at DESC`, [ownerId]);
  return rows.map(({ blocks, ...lesson }) => ({ ...lesson, blockCount: blocks.length }));
}

export async function getLesson(db, ownerId, id) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM lessons l WHERE id = $1 AND owner_id = $2`, [id, ownerId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function createLesson(db, ownerId, { title, subject, blocks }) {
  for (let tries = 0; tries < 5; tries += 1) {
    const { rows } = await db.query(
      `INSERT INTO lessons (owner_id, title, subject, join_code, draft) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (join_code) DO NOTHING RETURNING id`,
      [ownerId, title, subject, joinCode(), JSON.stringify(blocks)],
    );
    if (rows[0]) return getLesson(db, ownerId, rows[0].id);
  }
  throw new Error('Could not find a free join code');
}

export async function saveLesson(db, ownerId, id, { title, subject, blocks, revision }) {
  // The revision check is inside the UPDATE, so two saves cannot both win.
  const { rows } = await db.query(
    `UPDATE lessons SET title = $1, subject = $2, draft = $3, revision = revision + 1, updated_at = now()
     WHERE id = $4 AND owner_id = $5 AND revision = $6 RETURNING revision`,
    [title, subject, JSON.stringify(blocks), id, ownerId, revision],
  );
  if (rows[0]) return rows[0].revision;
  await getLesson(db, ownerId, id);
  throw new HttpError(409, 'newer_draft', 'This lesson was changed somewhere else.');
}

export async function duplicateLesson(db, ownerId, id) {
  const lesson = await getLesson(db, ownerId, id);
  return createLesson(db, ownerId, {
    title: `${lesson.title} (copy)`.slice(0, 120),
    subject: lesson.subject,
    blocks: lesson.blocks.map(copyBlock),
  });
}

export async function deleteLesson(db, ownerId, id) {
  const { rows } = await db.query('DELETE FROM lessons WHERE id = $1 AND owner_id = $2 RETURNING id', [id, ownerId]);
  if (!rows[0]) throw notFound();
}

export function publishLesson(db, ownerId, id) {
  return db.transaction(async (tx) => {
    // Lock the lesson so two clicks cannot create the same version number.
    await tx.query('SELECT id FROM lessons WHERE id = $1 AND owner_id = $2 FOR UPDATE', [id, ownerId]);
    const lesson = await getLesson(tx, ownerId, id);
    const problems = publishProblems(lesson);
    if (problems.length) throw new HttpError(422, 'not_ready', 'Fix these before publishing.', { problems });
    const content = { title: lesson.title, subject: lesson.subject, blocks: lesson.blocks };
    const { rows } = await tx.query(
      'INSERT INTO lesson_versions (lesson_id, number, content) VALUES ($1, $2, $3) RETURNING id, number',
      [id, (lesson.publishedVersion ?? 0) + 1, JSON.stringify(content)],
    );
    return { ...rows[0], joinCode: lesson.joinCode };
  });
}
