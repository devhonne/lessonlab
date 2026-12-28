import { checkAnswer, copyBlock, newId, publishProblems } from '../../../shared/blocks.js';
import { compareVersions, summarise } from '../../../server/src/services/confusion.js';
import { ApiError } from '../shared/api.js';
import sample from './sample.json';

// Answers the same requests as the real server, but keeps everything in this
// browser. The scoring and answer rules are the server's own code.
const KEY = 'lessonlab-demo-v1';
const teacher = { id: 'demo', name: 'Demo Teacher', email: 'demo@lessonlab.test' };
const missing = () => new ApiError(404, { code: 'not_found', message: 'We could not find that.' });
const now = () => new Date().toISOString();

const load = () => JSON.parse(localStorage.getItem(KEY)) ?? structuredClone(sample);
function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { throw new ApiError(507, { message: 'This browser has no space left for the demo. Reset it from your lessons page.' }); }
}

function newCode(lessons) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => letters[byte % letters.length]).join('');
  return lessons.some((lesson) => lesson.joinCode === code) ? newCode(lessons) : code;
}

const view = ({ versions, ...lesson }) => ({ ...lesson, publishedVersion: versions.at(-1)?.number ?? null });

function create(data, { title, subject, blocks = [] }) {
  const lesson = { id: newId(), title, subject, blocks, joinCode: newCode(data.lessons), revision: 1, updatedAt: now(), versions: [] };
  data.lessons.push(lesson);
  return { lesson: view(lesson) };
}

function insights(data, lesson, number) {
  const versions = lesson.versions.toReversed();
  const base = { title: lesson.title, subject: lesson.subject, versions: versions.map((item) => ({ number: item.number, publishedAt: item.publishedAt })) };
  if (!versions.length) return { ...base, version: null, blocks: [], started: 0, finished: 0, sample: false };
  const version = number ? versions.find((item) => item.number === number) : versions[0];
  if (!version) throw missing();
  const attempts = data.attempts.filter((attempt) => attempt.versionId === version.id);
  return {
    ...base,
    version: version.number,
    started: attempts.length,
    finished: attempts.filter((attempt) => attempt.completedAt).length,
    sample: attempts.some((attempt) => attempt.sample),
    blocks: summarise(version.content.blocks, attempts),
  };
}

function lessonRequest(data, method, id, action, query, body) {
  if (!id) {
    if (method === 'POST') return create(data, body);
    const newest = data.lessons.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { lessons: newest.map((lesson) => ({ ...view(lesson), blockCount: lesson.blocks.length })) };
  }
  const lesson = data.lessons.find((item) => item.id === id);
  if (!lesson) throw missing();

  switch (`${method} ${action ?? ''}`) {
    case 'GET ': return { lesson: view(lesson) };
    case 'PATCH ': {
      if (body.revision !== lesson.revision) throw new ApiError(409, { code: 'newer_draft', message: 'This lesson was changed somewhere else.' });
      const { title, subject, blocks } = body;
      Object.assign(lesson, { title, subject, blocks, revision: lesson.revision + 1, updatedAt: now() });
      return { revision: lesson.revision };
    }
    case 'DELETE ': {
      const versionIds = lesson.versions.map((version) => version.id);
      data.lessons = data.lessons.filter((item) => item !== lesson);
      data.attempts = data.attempts.filter((attempt) => !versionIds.includes(attempt.versionId));
      return null;
    }
    case 'POST duplicate':
      return create(data, { title: `${lesson.title} (copy)`.slice(0, 120), subject: lesson.subject, blocks: lesson.blocks.map(copyBlock) });
    case 'POST publish': {
      const problems = publishProblems(lesson);
      if (problems.length) throw new ApiError(422, { code: 'not_ready', message: 'Fix these before publishing.', problems });
      const version = { id: newId(), number: (lesson.versions.at(-1)?.number ?? 0) + 1, publishedAt: now(), content: structuredClone({ title: lesson.title, subject: lesson.subject, blocks: lesson.blocks }) };
      lesson.versions.push(version);
      return { version: { id: version.id, number: version.number, joinCode: lesson.joinCode } };
    }
    case 'GET insights': return insights(data, lesson, Number(query.get('version')));
    case 'GET compare': {
      const [from, to] = [Number(query.get('from')), Number(query.get('to'))];
      return { from, to, rows: compareVersions(insights(data, lesson, from).blocks, insights(data, lesson, to).blocks) };
    }
    default: throw missing();
  }
}

function saveEvents(data, attempt, events) {
  const version = data.lessons.flatMap((lesson) => lesson.versions).find((item) => item.id === attempt.versionId);
  if (!version) throw missing();
  const known = new Set(attempt.events.map((event) => event.id));
  for (const { id, blockId, sequence, type, payload } of events) {
    if (known.has(id)) continue;
    const block = version.content.blocks.find((item) => item.id === blockId);
    const checked = type === 'answer' ? { ...payload, correct: checkAnswer(block, payload.answer) } : payload;
    attempt.events.push({ id, blockId, sequence, type, payload: checked });
    if (type === 'complete') attempt.completedAt ??= now();
  }
  attempt.lastSeenAt = now();
  return { saved: events.map((event) => event.id) };
}

function handle(data, path, { method = 'GET', body }) {
  const url = new URL(path, location.origin);
  const [area, id, action] = url.pathname.slice(1).split('/').map(decodeURIComponent);
  if (area === 'auth') return { teacher };
  if (area === 'lessons') return lessonRequest(data, method, id, action, url.searchParams, body);
  if (area === 'uploads') throw new ApiError(400, { message: 'Uploads need the full app. Paste an https image link here instead.' });
  if (area === 'join') {
    const version = data.lessons.find((lesson) => lesson.joinCode === id.toUpperCase())?.versions.at(-1);
    if (!version) throw missing();
    return { versionId: version.id, number: version.number, content: version.content };
  }
  if (area === 'attempts') {
    const attempt = data.attempts.find((item) => item.id === id);
    if (action === 'events') {
      if (!attempt) throw missing();
      return saveEvents(data, attempt, body.events);
    }
    if (!attempt) data.attempts.push({ id, versionId: body.versionId, nickname: body.nickname, lastSeenAt: now(), completedAt: null, sample: false, events: [] });
    return null;
  }
  throw missing();
}

// A lock stops two tabs from overwriting each other's changes.
export function demoApi(path, options) {
  return navigator.locks.request(KEY, () => {
    if (path === '/demo/reset') { localStorage.removeItem(KEY); return null; }
    const data = load();
    const result = handle(data, path, options);
    if ((options.method ?? 'GET') !== 'GET') save(data);
    return structuredClone(result);
  });
}
