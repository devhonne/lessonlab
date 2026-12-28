// The built app with an in-memory database, filled with sample data.
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../../server/src/app.js';
import { migrate, openDb } from '../../server/src/db/index.js';
import { seed } from '../../server/src/db/seed.js';

const dataDir = await mkdtemp(path.join(tmpdir(), 'lessonlab-e2e-'));
const db = await openDb();
await migrate(db);
await seed(db, { email: 'demo@example.test', password: 'sample-pass-1' });
createApp({ db, config: { production: false, origin: '', dataDir, rateLimits: false } }).listen(3100);
