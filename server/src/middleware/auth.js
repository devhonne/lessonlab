import { HttpError } from '../errors.js';
import { hashToken, newToken } from '../services/passwords.js';

const COOKIE = 'lessonlab_session';
const WEEK = 7 * 24 * 60 * 60 * 1000;

const readCookie = (req) => req.headers.cookie
  ?.split(';').map((part) => part.trim())
  .find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export async function startSession(db, res, userId, secure) {
  const token = newToken();
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [hashToken(token), userId, new Date(Date.now() + WEEK)]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, maxAge: WEEK, path: '/' });
}

export async function endSession(db, req, res) {
  const token = readCookie(req);
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, { path: '/' });
}

export const requireTeacher = (db) => async (req, _res, next) => {
  const token = readCookie(req);
  const { rows } = token
    ? await db.query('SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()', [hashToken(token)])
    : { rows: [] };
  if (!rows[0]) throw new HttpError(401, 'login_required', 'Please log in first.');
  req.teacher = rows[0];
  next();
};

// Browsers send Origin on every request that changes data, so a different
// value means another website is trying to use the teacher's cookie.
export const checkOrigin = (allowed) => (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const expected = allowed || `${req.protocol}://${req.get('host')}`;
  if (origin && origin !== expected) throw new HttpError(403, 'wrong_origin', 'This request came from another site.');
  next();
};
