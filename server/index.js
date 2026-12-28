import { createApp } from './src/app.js';
import { config } from './src/config.js';
import { migrate, openDb } from './src/db/index.js';

const db = await openDb({ url: config.databaseUrl, dataDir: config.dataDir });
await migrate(db);
const server = createApp({ db, config }).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`LessonLab server is running on http://localhost:${config.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await db.close(); process.exit(0); }));
}
