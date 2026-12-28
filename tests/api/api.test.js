import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createBlock } from '../../shared/blocks.js';
import { createApp } from '../../server/src/app.js';
import { migrate, openDb } from '../../server/src/db/index.js';
import { seed } from '../../server/src/db/seed.js';

let db; let app; let dataDir; let ana; let ben;

async function teacher(email) {
  const agent = request.agent(app);
  await agent.post('/api/auth/signup').send({ name: 'Test', email, password: 'long-enough-pass' }).expect(201);
  return agent;
}

const blank = () => ({ ...createBlock('blank'), sentence: 'One plus one is ___', answers: ['2'] });
const lessonBody = () => ({ title: 'Sums', subject: 'Data', blocks: [{ ...createBlock('text'), heading: 'Hello' }, blank()] });

async function publishedLesson(agent = ana) {
  const { body: { lesson } } = await agent.post('/api/lessons').send(lessonBody()).expect(201);
  await agent.post(`/api/lessons/${lesson.id}/publish`).expect(201);
  const { body: joined } = await request(app).get(`/api/join/${lesson.joinCode}`).expect(200);
  return { lesson, joined };
}

async function startAttempt(joined) {
  const id = randomUUID();
  const token = 'Bearer '.concat('t'.repeat(43));
  await request(app).put(`/api/attempts/${id}`).set('Authorization', token).send({ versionId: joined.versionId, nickname: 'Sam' }).expect(204);
  return { id, token };
}
const event = (block, type, payload = {}, sequence = 0) => ({ id: randomUUID(), blockId: block.id, type, payload, sequence, clientTime: new Date().toISOString() });

beforeAll(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'lessonlab-'));
  // Set TEST_DATABASE_URL to an empty database to run these on real PostgreSQL.
  db = await openDb({ url: process.env.TEST_DATABASE_URL });
  await migrate(db);
  app = createApp({ db, config: { production: false, origin: '', dataDir, rateLimits: false } });
  ana = await teacher('ana@example.test');
  ben = await teacher('ben@example.test');
});
afterAll(async () => { await db?.close(); await rm(dataDir, { recursive: true, force: true }); });

describe('accounts', () => {
  it('stores a hash and never the password', async () => {
    const { rows } = await db.query('SELECT password_hash FROM users');
    expect(rows.every((row) => !row.password_hash.includes('long-enough-pass'))).toBe(true);
  });
  it('gives the same error for a wrong password and an unknown email', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: 'ana@example.test', password: 'nope' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'who@example.test', password: 'nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });
  it('uses a cookie that scripts cannot read, and logs out', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email: 'ana@example.test', password: 'long-enough-pass' }).expect(200);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/i);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
  });
  it('refuses changes sent from another website', async () => {
    await ana.post('/api/lessons').set('Origin', 'https://evil.test').send(lessonBody()).expect(403);
  });
});

describe('lessons', () => {
  it('hides one teacher\'s lesson from another on every route', async () => {
    const { body: { lesson } } = await ana.post('/api/lessons').send(lessonBody());
    const url = `/api/lessons/${lesson.id}`;
    await ben.get(url).expect(404);
    await ben.patch(url).send({ ...lessonBody(), revision: 1 }).expect(404);
    await ben.post(`${url}/duplicate`).expect(404);
    await ben.post(`${url}/publish`).expect(404);
    await ben.get(`${url}/insights`).expect(404);
    await ben.get(`${url}/compare?from=1&to=1`).expect(404);
    await ben.delete(url).expect(404);
    await request(app).get(url).expect(401);
    await ana.get(url).expect(200);
  });
  it('rejects a save based on an old revision', async () => {
    const { body: { lesson } } = await ana.post('/api/lessons').send(lessonBody());
    const save = (title, revision) => ana.patch(`/api/lessons/${lesson.id}`).send({ title, subject: 'Data', blocks: lesson.blocks, revision });
    await save('First', 1).expect(200, { revision: 2 });
    await save('Second', 1).expect(409);
    expect((await ana.get(`/api/lessons/${lesson.id}`)).body.lesson.title).toBe('First');
  });
  it('rejects unknown fields and bad ids', async () => {
    await ana.post('/api/lessons').send({ ...lessonBody(), owner_id: 'x' }).expect(400);
    await ana.get('/api/lessons/not-an-id').expect(404);
  });
  it('explains why a lesson cannot be published', async () => {
    const { body: { lesson } } = await ana.post('/api/lessons').send({ title: '', subject: 'Code', blocks: [createBlock('choice')] });
    const res = await ana.post(`/api/lessons/${lesson.id}/publish`).expect(422);
    expect(res.body.error.problems.length).toBeGreaterThan(1);
  });
  it('keeps a published version the same when the draft changes', async () => {
    const { lesson } = await publishedLesson();
    await ana.patch(`/api/lessons/${lesson.id}`).send({ title: 'Changed', subject: 'Data', blocks: lesson.blocks, revision: 1 }).expect(200);
    const { body } = await request(app).get(`/api/join/${lesson.joinCode}`);
    expect(body.content.title).toBe('Sums');
  });
  it('makes copies and deletes lessons', async () => {
    const { body: { lesson } } = await ana.post('/api/lessons').send(lessonBody());
    const { body: { lesson: copy } } = await ana.post(`/api/lessons/${lesson.id}/duplicate`).expect(201);
    expect(copy.joinCode).not.toBe(lesson.joinCode);
    expect(copy.blocks[0].id).not.toBe(lesson.blocks[0].id);
    await ana.delete(`/api/lessons/${lesson.id}`).expect(204);
    await ana.get(`/api/lessons/${lesson.id}`).expect(404);
  });
});

describe('student events', () => {
  it('saves a repeated batch once', async () => {
    const { joined } = await publishedLesson();
    const attempt = await startAttempt(joined);
    const events = [event(joined.content.blocks[0], 'view'), event(joined.content.blocks[1], 'complete', {}, 1)];
    for (let i = 0; i < 2; i += 1) {
      const res = await request(app).post(`/api/attempts/${attempt.id}/events`).set('Authorization', attempt.token).send({ events }).expect(200);
      expect(res.body.saved).toHaveLength(2);
    }
    const { rows } = await db.query('SELECT count(*)::int AS n FROM events WHERE attempt_id = $1', [attempt.id]);
    expect(rows[0].n).toBe(2);
  });
  it('checks answers itself', async () => {
    const { joined } = await publishedLesson();
    const attempt = await startAttempt(joined);
    const send = (payload) => request(app).post(`/api/attempts/${attempt.id}/events`).set('Authorization', attempt.token).send({ events: [event(joined.content.blocks[1], 'answer', payload)] });
    await send({ answer: '3', correct: true }).expect(400);
    await send({ answer: '3' }).expect(200);
    const { rows } = await db.query('SELECT payload FROM events WHERE attempt_id = $1', [attempt.id]);
    expect(rows[0].payload.correct).toBe(false);
  });
  it('refuses another student\'s token, unknown blocks and oversized batches', async () => {
    const { joined } = await publishedLesson();
    const attempt = await startAttempt(joined);
    const post = (token, events) => request(app).post(`/api/attempts/${attempt.id}/events`).set('Authorization', token).send({ events });
    const view = event(joined.content.blocks[0], 'view');
    await post(`Bearer ${'x'.repeat(43)}`, [view]).expect(401);
    await post(attempt.token, [event({ id: randomUUID() }, 'view')]).expect(400);
    await post(attempt.token, Array(101).fill(view)).expect(400);
    await request(app).get('/api/join/NOPE99').expect(404);
  });
});

describe('uploads', () => {
  it('accepts a real PNG and refuses files that only claim to be one', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
    const res = await ana.post('/api/uploads').set('Content-Type', 'image/png').send(png).expect(201);
    expect(res.body.url).toMatch(/^\/uploads\/[\w-]+\.png$/);
    const image = await request(app).get(res.body.url).expect(200).expect('Content-Type', 'image/png');
    expect(image.body.equals(png)).toBe(true);
    await request(app).get('/uploads/missing.png').expect(404);
    await ana.post('/api/uploads').set('Content-Type', 'image/png').send(Buffer.from('<svg onload=alert(1)>')).expect(400);
    await ana.post('/api/uploads').set('Content-Type', 'image/png').send(Buffer.alloc(3 * 1024 * 1024)).expect(413);
    await request(app).post('/api/uploads').set('Content-Type', 'image/png').send(png).expect(401);
  });
});

describe('sample data', () => {
  it('shows the confusing block first and an improvement in version 2', async () => {
    const login = { email: 'demo@example.test', password: 'sample-pass-1' };
    expect(await seed(db, login)).toBe(true);
    expect(await seed(db, login)).toBe(false);
    const demo = request.agent(app);
    await demo.post('/api/auth/login').send(login).expect(200);
    const { body: { lessons } } = await demo.get('/api/lessons');
    const lesson = lessons.find((item) => item.publishedVersion === 2);
    const { body } = await demo.get(`/api/lessons/${lesson.id}/insights?version=1`).expect(200);
    expect(body.sample).toBe(true);
    expect(body.started).toBe(14);
    const highest = body.blocks.toSorted((a, b) => b.score - a.score)[0];
    expect(highest.block.heading).toBe('Lexical environments');
    const { body: compared } = await demo.get(`/api/lessons/${lesson.id}/compare?from=1&to=2`).expect(200);
    const row = compared.rows.find((item) => item.block.id === highest.block.id);
    expect(row.change).toBe('edited');
    expect(row.after).toBeLessThan(row.before);
  });
});
