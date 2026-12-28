import { config } from '../config.js';
import { migrate, openDb } from './index.js';

const db = await openDb({ url: config.databaseUrl, dataDir: config.dataDir });
await migrate(db);
await db.close();
console.log('Database is up to date.');
