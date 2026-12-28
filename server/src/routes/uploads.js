import express, { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from '../errors.js';
import { requireTeacher } from '../middleware/auth.js';

// Look at the first bytes of the file. The name and type sent by the
// browser can be faked.
export function imageType(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

export function uploadRoutes({ db, config, limit }) {
  const router = Router();
  const folder = path.join(config.dataDir, 'uploads');
  router.post('/', limit(60, 15), requireTeacher(db), express.raw({ type: () => true, limit: '2mb' }), async (req, res) => {
    const type = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
    if (!type) throw new HttpError(400, 'bad_image', 'Use a PNG, JPEG or WebP image.');
    const name = `${randomUUID()}.${type}`;
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, name), req.body);
    res.status(201).json({ url: `/uploads/${name}` });
  });
  return router;
}
