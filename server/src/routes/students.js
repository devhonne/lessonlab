import { Router } from 'express';
import { attemptSchema, eventsSchema } from '../../../shared/schemas.js';
import { checkAnswer } from '../../../shared/blocks.js';
import { HttpError, notFound } from '../errors.js';
import { checkId, parse } from '../middleware/validate.js';
import { hashToken } from '../services/passwords.js';

const readToken = (req) => {
  const token = req.get('authorization')?.match(/^Bearer ([\w-]{32,100})$/)?.[1];
  if (!token) throw new HttpError(401, 'bad_token', 'This attempt could not be verified.');
  return hashToken(token);
};

export function studentRoutes({ db, limit }) {
  const router = Router();
  router.param('id', checkId);

  router.get('/join/:code', limit(120, 1), async (req, res) => {
    const { rows } = await db.query(
      `SELECT v.id AS "versionId", v.number, v.content FROM lesson_versions v
       JOIN lessons l ON l.id = v.lesson_id WHERE l.join_code = $1 ORDER BY v.number DESC LIMIT 1`,
      [req.params.code.toUpperCase()],
    );
    if (!rows[0]) throw notFound();
    res.json(rows[0]);
  });

  router.put('/attempts/:id', limit(120, 1), async (req, res) => {
    const tokenHash = readToken(req);
    const { versionId, nickname } = parse(attemptSchema, req.body);
    const { rows: found } = await db.query('SELECT id FROM lesson_versions WHERE id = $1', [versionId]);
    if (!found[0]) throw notFound();
    await db.query(
      'INSERT INTO attempts (id, version_id, nickname, token_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
      [req.params.id, versionId, nickname, tokenHash],
    );
    const { rows } = await db.query('SELECT token_hash FROM attempts WHERE id = $1', [req.params.id]);
    if (rows[0].token_hash !== tokenHash) throw new HttpError(401, 'bad_token', 'This attempt could not be verified.');
    res.status(204).end();
  });

  router.post('/attempts/:id/events', limit(240, 1), async (req, res) => {
    const tokenHash = readToken(req);
    const { events } = parse(eventsSchema, req.body);
    const { rows: [attempt] } = await db.query(
      `SELECT a.token_hash, v.content FROM attempts a JOIN lesson_versions v ON v.id = a.version_id WHERE a.id = $1`,
      [req.params.id],
    );
    if (!attempt) throw notFound();
    if (attempt.token_hash !== tokenHash) throw new HttpError(401, 'bad_token', 'This attempt could not be verified.');

    const blocks = new Map(attempt.content.blocks.map((block) => [block.id, block]));
    const rows = events.map((event) => {
      const block = blocks.get(event.blockId);
      if (!block) throw new HttpError(400, 'unknown_block', 'That block is not part of this lesson.');
      // The browser's own verdict is ignored; the server checks again.
      const payload = event.type === 'answer'
        ? { ...event.payload, correct: checkAnswer(block, event.payload.answer), selfReported: block.type === 'code' }
        : event.payload;
      return { id: event.id, block_id: event.blockId, sequence: event.sequence, type: event.type, payload, client_time: event.clientTime };
    });

    await db.transaction(async (tx) => {
      // Sending the same batch twice is safe because event ids are unique.
      await tx.query(
        `INSERT INTO events (id, attempt_id, block_id, sequence, type, payload, client_time)
         SELECT x.id, $1::uuid, x.block_id, x.sequence, x.type, x.payload, x.client_time
         FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, block_id uuid, sequence integer, type text, payload jsonb, client_time timestamptz)
         ON CONFLICT (id) DO NOTHING`,
        [req.params.id, JSON.stringify(rows)],
      );
      await tx.query(
        `UPDATE attempts SET last_seen_at = now(),
           completed_at = CASE WHEN $2::boolean THEN COALESCE(completed_at, now()) ELSE completed_at END
         WHERE id = $1`,
        [req.params.id, events.some((event) => event.type === 'complete')],
      );
    });
    res.json({ saved: events.map((event) => event.id) });
  });
  return router;
}
