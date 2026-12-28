import { Router } from 'express';
import { loginSchema, signupSchema } from '../../../shared/schemas.js';
import { HttpError } from '../errors.js';
import { endSession, requireTeacher, startSession } from '../middleware/auth.js';
import { parse } from '../middleware/validate.js';
import { hashPassword, verifyPassword } from '../services/passwords.js';

export function authRoutes({ db, config, limit }) {
  const router = Router();
  const attempts = limit(20, 15);
  // Checked when the email is unknown, so both cases take the same time.
  const dummyHash = hashPassword('not a real password');

  router.post('/signup', attempts, async (req, res) => {
    const { name, email, password } = parse(signupSchema, req.body);
    const { rows } = await db.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email',
      [name, email, await hashPassword(password)],
    );
    if (!rows[0]) throw new HttpError(409, 'email_taken', 'An account with this email already exists.');
    await startSession(db, res, rows[0].id, config.production);
    res.status(201).json({ teacher: rows[0] });
  });

  router.post('/login', attempts, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const correct = await verifyPassword(password, user?.password_hash ?? await dummyHash);
    if (!user || !correct) throw new HttpError(401, 'wrong_login', 'That email or password is not right.');
    await startSession(db, res, user.id, config.production);
    res.json({ teacher: { id: user.id, name: user.name, email: user.email } });
  });

  router.post('/logout', async (req, res) => {
    await endSession(db, req, res);
    res.status(204).end();
  });

  router.get('/me', requireTeacher(db), (req, res) => res.json({ teacher: req.teacher }));
  return router;
}
