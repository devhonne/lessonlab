import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { checkAnswer } from '../../../shared/blocks.js';
import { config } from '../config.js';
import { createLesson, publishLesson, saveLesson } from '../services/lessons.js';
import { expectedSeconds } from '../services/confusion.js';
import { hashPassword, hashToken, newToken } from '../services/passwords.js';
import { migrate, openDb } from './index.js';
import { chartLesson, closuresLesson, contrastLesson, improvedClosures } from './sampleLessons.js';

// The same names always give the same numbers, so the demo never changes.
const chance = (...parts) => createHash('sha256').update(parts.join('|')).digest().readUInt32BE(0) / 2 ** 32;

const wrongAnswer = {
  choice: (block) => block.options.find((option) => option.id !== block.correct).id,
  blank: () => 'not sure',
  order: (block) => block.items.map((item) => item.id).reverse(),
  code: (block) => ({ passed: 0, total: block.tests.length }),
};
const rightAnswer = {
  choice: (block) => block.correct,
  blank: (block) => block.answers[0],
  order: (block) => block.items.map((item) => item.id),
  code: (block) => ({ passed: block.tests.length, total: block.tests.length }),
};

async function addSampleAttempts(db, versionId, blocks, count, hard) {
  const twoDaysAgo = Date.now() - 48 * 60 * 60 * 1000;
  for (let student = 0; student < count; student += 1) {
    const attemptId = randomUUID();
    const rows = [];
    const add = (block, type, payload) => rows.push({ id: randomUUID(), block_id: block.id, sequence: rows.length, type, payload, client_time: new Date(twoDaysAgo + rows.length * 1000).toISOString() });
    let finished = true;

    for (const [index, block] of blocks.entries()) {
      const difficulty = hard[index] ?? 0.12;
      const roll = (name) => chance(count, student, index, name) < difficulty;
      add(block, 'view', {});
      let seconds = expectedSeconds(block) * (roll('slow') ? 2.6 : 0.9);
      while (seconds > 0) { add(block, 'active_time', { seconds: Math.min(15, seconds) }); seconds -= 15; }
      if (wrongAnswer[block.type]) {
        if (roll('wrong')) add(block, 'answer', { answer: wrongAnswer[block.type](block) });
        add(block, 'answer', { answer: rightAnswer[block.type](block) });
      }
      // Students go back when the block before this one was hard.
      const previous = hard[index - 1] ?? 0.12;
      if (index > 0 && chance(student, index, 'back', count) < previous * 0.8) { add(blocks[index - 1], 'view', {}); add(block, 'view', {}); }
      if (difficulty > 0.4 && chance(student, index, 'exit', count) < 0.15) { finished = false; break; }
    }
    if (finished) add(blocks.at(-1), 'complete', {});
    for (const row of rows) {
      if (row.type === 'answer') {
        const block = blocks.find((item) => item.id === row.block_id);
        row.payload.correct = checkAnswer(block, row.payload.answer);
        row.payload.selfReported = block.type === 'code';
      }
    }

    await db.query(
      `INSERT INTO attempts (id, version_id, nickname, token_hash, is_sample, started_at, last_seen_at, completed_at)
       VALUES ($1, $2, $3, $4, true, $5, $5, $6)`,
      [attemptId, versionId, `Sample student ${student + 1}`, hashToken(newToken()), new Date(twoDaysAgo), finished ? new Date(twoDaysAgo) : null],
    );
    await db.query(
      `INSERT INTO events (id, attempt_id, block_id, sequence, type, payload, client_time)
       SELECT x.id, $1::uuid, x.block_id, x.sequence, x.type, x.payload, x.client_time
       FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, block_id uuid, sequence integer, type text, payload jsonb, client_time timestamptz)`,
      [attemptId, JSON.stringify(rows)],
    );
  }
}

export async function seed(db, { email, password }) {
  const { rows } = await db.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id',
    ['Demo Teacher', email.toLowerCase(), await hashPassword(password)],
  );
  if (!rows[0]) return false;
  const teacher = rows[0].id;

  for (const make of [contrastLesson, chartLesson]) {
    const lesson = await createLesson(db, teacher, make());
    await publishLesson(db, teacher, lesson.id);
  }
  const lesson = await createLesson(db, teacher, closuresLesson());
  const first = await publishLesson(db, teacher, lesson.id);
  await addSampleAttempts(db, first.id, lesson.blocks, 14, { 3: 0.85, 4: 0.5 });
  const improved = improvedClosures(lesson);
  await saveLesson(db, teacher, lesson.id, { ...improved, revision: 1 });
  const second = await publishLesson(db, teacher, lesson.id);
  await addSampleAttempts(db, second.id, improved.blocks, 12, { 3: 0.2, 4: 0.3 });
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { DEMO_EMAIL: email, DEMO_PASSWORD: password } = process.env;
  if (!email || !password) {
    console.error('Set DEMO_EMAIL and DEMO_PASSWORD in .env first.');
    process.exit(1);
  }
  const db = await openDb({ url: config.databaseUrl, dataDir: config.dataDir });
  await migrate(db);
  const added = await seed(db, { email, password });
  await db.close();
  console.log(added ? `Sample data added. Log in as ${email}.` : 'The demo teacher already exists, so nothing was changed.');
}
