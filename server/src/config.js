import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../..', import.meta.url));
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const config = {
  port: Number(process.env.PORT) || 3000,
  production: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.DATABASE_URL || '',
  origin: process.env.APP_ORIGIN || '',
  dataDir: process.env.DATA_DIR || path.join(root, 'data'),
  rateLimits: process.env.RATE_LIMITS !== 'off',
};
