// Builds the version for GitHub Pages into dist-demo/. The sample data comes
// from the same seed as the real app.
import { copyFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import { migrate, openDb } from './server/src/db/index.js';
import { seed } from './server/src/db/seed.js';

const db = await openDb();
await migrate(db);
await seed(db, { email: 'demo@lessonlab.test', password: 'not-used-in-demo' });
const all = async (sql) => (await db.query(sql)).rows;
const versions = await all('SELECT id, lesson_id, number, content, published_at AS "publishedAt" FROM lesson_versions ORDER BY number');
const events = await all('SELECT id, attempt_id, block_id AS "blockId", sequence, type, payload FROM events ORDER BY sequence');
const lessons = (await all('SELECT id, title, subject, join_code AS "joinCode", draft AS blocks, revision, updated_at AS "updatedAt" FROM lessons'))
  .map((lesson) => ({ ...lesson, versions: versions.filter((item) => item.lesson_id === lesson.id).map(({ lesson_id: _id, ...item }) => item) }));
const attempts = (await all('SELECT id, version_id AS "versionId", nickname, last_seen_at AS "lastSeenAt", completed_at AS "completedAt", is_sample AS sample FROM attempts'))
  .map((attempt) => ({ ...attempt, events: events.filter((item) => item.attempt_id === attempt.id).map(({ attempt_id: _id, ...item }) => item) }));
await db.close();
await writeFile('client/src/demo/sample.json', JSON.stringify({ lessons, attempts }));

// .env may say development, which would build the larger debug version.
process.env.NODE_ENV = 'production';
process.env.VITE_DEMO = 'true';
await build();
await copyFile('server/src/sandbox.html', 'dist-demo/sandbox.html');
await writeFile('dist-demo/.nojekyll', '');
