import express, { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { HttpError, notFound } from '../errors.js';
import { requireTeacher } from '../middleware/auth.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const MAX_IMAGES = 50;

// Look at the first bytes of the file. The name and type sent by the
// browser can be faked.
export function imageType(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

export function uploadRoutes({ db, limit }) {
  const router = Router();
  router.post('/', limit(60, 15), requireTeacher(db), express.raw({ type: () => true, limit: '2mb' }), async (req, res) => {
    const type = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
    if (!type) throw new HttpError(400, 'bad_image', 'Use a PNG, JPEG or WebP image.');
    const name = `${randomUUID()}.${type}`;
    // Images live in the database because free hosts wipe their disk on restart.
    const { rows } = await db.query(
      `INSERT INTO images (name, owner_id, type, bytes)
       SELECT $1, $2::uuid, $3, $4 WHERE (SELECT count(*) FROM images WHERE owner_id = $2::uuid) < $5::int
       RETURNING name`,
      [name, req.teacher.id, type, req.body, MAX_IMAGES],
    );
    if (!rows[0]) throw new HttpError(409, 'too_many_images', `You can upload up to ${MAX_IMAGES} images. Use an image link instead.`);
    res.status(201).json({ url: `/uploads/${name}` });
  });
  return router;
}

// Open to everyone, because students see lesson images without logging in.
export function imageRoutes({ db }) {
  const router = Router();
  router.get('/:name', async (req, res) => {
    const { rows: [image] } = await db.query('SELECT type, bytes FROM images WHERE name = $1', [req.params.name]);
    if (!image) throw notFound();
    res.set({ 'Content-Type': MIME[image.type], 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(Buffer.from(image.bytes));
  });
  return router;
}
