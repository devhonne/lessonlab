import { Router } from 'express';
import { z } from 'zod';
import { lessonSchema, saveSchema } from '../../../shared/schemas.js';
import { requireTeacher } from '../middleware/auth.js';
import { checkId, parse } from '../middleware/validate.js';
import { compareVersions } from '../services/confusion.js';
import { getInsights } from '../services/insights.js';
import * as lessons from '../services/lessons.js';

const versionNumber = z.coerce.number().int().min(1);

export function lessonRoutes({ db }) {
  const router = Router();
  router.use(requireTeacher(db));
  router.param('id', checkId);

  router.get('/', async (req, res) => {
    res.json({ lessons: await lessons.listLessons(db, req.teacher.id) });
  });
  router.post('/', async (req, res) => {
    const lesson = await lessons.createLesson(db, req.teacher.id, parse(lessonSchema, req.body));
    res.status(201).json({ lesson });
  });
  router.get('/:id', async (req, res) => {
    res.json({ lesson: await lessons.getLesson(db, req.teacher.id, req.params.id) });
  });
  router.patch('/:id', async (req, res) => {
    res.json({ revision: await lessons.saveLesson(db, req.teacher.id, req.params.id, parse(saveSchema, req.body)) });
  });
  router.delete('/:id', async (req, res) => {
    await lessons.deleteLesson(db, req.teacher.id, req.params.id);
    res.status(204).end();
  });
  router.post('/:id/duplicate', async (req, res) => {
    res.status(201).json({ lesson: await lessons.duplicateLesson(db, req.teacher.id, req.params.id) });
  });
  router.post('/:id/publish', async (req, res) => {
    res.status(201).json({ version: await lessons.publishLesson(db, req.teacher.id, req.params.id) });
  });

  router.get('/:id/insights', async (req, res) => {
    const version = req.query.version === undefined ? undefined : parse(versionNumber, req.query.version);
    res.json(await getInsights(db, req.teacher.id, req.params.id, version));
  });
  router.get('/:id/compare', async (req, res) => {
    const from = parse(versionNumber, req.query.from);
    const to = parse(versionNumber, req.query.to);
    const before = await getInsights(db, req.teacher.id, req.params.id, from);
    const after = await getInsights(db, req.teacher.id, req.params.id, to);
    res.json({ from, to, rows: compareVersions(before.blocks, after.blocks) });
  });
  return router;
}
