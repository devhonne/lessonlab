import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// Both databases speak PostgreSQL, so the rest of the app only sees
// query() and transaction() and never needs to know which one is running.
export async function openDb({ url, dataDir } = {}) {
  if (url) return openPostgres(url);
  return openPglite(dataDir);
}

async function openPostgres(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url });
  // Hosted databases close idle connections. The pool opens a new one when
  // needed, but without this listener the whole server would stop.
  pool.on('error', (error) => console.error('Idle database connection closed:', error.message));
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql),
    close: () => pool.end(),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work({ query: (sql, params) => client.query(sql, params) });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

async function openPglite(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) await mkdir(dataDir, { recursive: true });
  // Without a folder PGlite keeps everything in memory, which the tests use.
  const lite = await PGlite.create(dataDir ? path.join(dataDir, 'db') : undefined);
  return {
    query: (sql, params) => lite.query(sql, params),
    exec: (sql) => lite.exec(sql),
    close: () => lite.close(),
    transaction: (work) => lite.transaction((tx) => work({ query: (sql, params) => tx.query(sql, params) })),
  };
}

export async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const { rows } = await db.query('SELECT name FROM migrations');
  const applied = new Set(rows.map((row) => row.name));
  const folder = new URL('./migrations/', import.meta.url);
  const files = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();
  for (const name of files) {
    if (applied.has(name)) continue;
    const sql = await readFile(new URL(name, folder), 'utf8');
    await db.exec(`BEGIN; ${sql}; INSERT INTO migrations (name) VALUES ('${name}'); COMMIT;`);
  }
}
