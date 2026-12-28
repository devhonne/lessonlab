import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import { root } from './config.js';
import { HttpError, notFound } from './errors.js';
import { checkOrigin } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { lessonRoutes } from './routes/lessons.js';
import { studentRoutes } from './routes/students.js';
import { uploadRoutes } from './routes/uploads.js';

export function createApp({ db, config }) {
  const app = express();
  if (config.production) app.set('trust proxy', 1);

  const limit = (max, minutes) => (config.rateLimits
    ? rateLimit({
      windowMs: minutes * 60_000,
      limit: max,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new HttpError(429, 'too_many', 'Too many tries. Please wait a little.')),
    })
    : (_req, _res, next) => next());

  // This page runs student code, so it gets much stricter rules of its own.
  // It is cached by the browser so code blocks also work offline.
  app.get('/sandbox.html', (_req, res) => {
    res.set({
      'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; frame-ancestors 'self'",
      'Cache-Control': 'public, max-age=604800',
      'X-Content-Type-Options': 'nosniff',
    });
    res.sendFile(path.join(root, 'server/src/sandbox.html'));
  });

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'https:', 'data:'],
        mediaSrc: ["'self'", 'https:'],
        frameSrc: ["'self'", 'https://www.youtube-nocookie.com'],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: config.production && config.origin.startsWith('https') ? [] : null,
      },
    },
    // YouTube refuses to play embeds when it cannot see which site they are on.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  const api = express.Router();
  const context = { db, config, limit };
  api.use(checkOrigin(config.origin));
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use('/uploads', uploadRoutes(context));
  api.use(express.json({ limit: '1mb' }));
  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ ok: true });
  });
  api.use('/auth', authRoutes(context));
  api.use('/lessons', lessonRoutes(context));
  api.use(studentRoutes(context));
  api.use((_req, _res, next) => next(notFound()));
  app.use('/api', api);

  app.use('/uploads', express.static(path.join(config.dataDir, 'uploads'), { immutable: true, maxAge: '1y', index: false }));
  app.get('/join/:code', (req, res) => res.redirect(`/learn.html?code=${encodeURIComponent(req.params.code)}`));

  const dist = path.join(root, 'dist');
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
  app.use((_req, res) => res.status(404).type('text').send('Page not found'));

  app.use((error, _req, res, _next) => {
    const known = error instanceof HttpError;
    const status = known ? error.status : error.status ?? 500;
    if (status >= 500) console.error(error);
    let message = 'Something went wrong on our side. Please try again.';
    if (known) message = error.message;
    else if (status === 413) message = 'That is too large.';
    else if (status < 500) message = 'We could not read that request.';
    res.status(status).json({ error: { code: known ? error.code : 'error', message, ...error.extra } });
  });
  return app;
}
