// Rules about lesson blocks that the browser and the server both need.

export const SUBJECTS = ['Code', 'Design', 'Data', 'Science'];

export const BLOCK_NAMES = {
  text: 'Text',
  video: 'Video',
  choice: 'Multiple choice',
  blank: 'Fill in the blank',
  order: 'Put in order',
  code: 'Code',
};

export const QUESTION_TYPES = ['choice', 'blank', 'order', 'code'];
export const isQuestion = (block) => QUESTION_TYPES.includes(block.type);

// randomUUID() is missing on plain http pages, such as a phone opening
// http://192.168.x.x, so build the same kind of id from random bytes there.
export function newId() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

export function createBlock(type) {
  const id = newId();
  const option = () => ({ id: newId(), text: '' });
  switch (type) {
    case 'text':
      return { id, type, heading: '', body: '', image: { url: '', alt: '' } };
    case 'video':
      return { id, type, title: '', url: '', transcript: '', seconds: 60 };
    case 'choice':
      return { id, type, question: '', options: [option(), option()], correct: '', explanation: '' };
    case 'blank':
      return { id, type, sentence: '', answers: [], explanation: '' };
    case 'order':
      return { id, type, question: '', items: [option(), option(), option()], explanation: '' };
    case 'code':
      return { id, type, question: '', starter: '', tests: [{ call: '', expected: '' }], explanation: '' };
    default:
      throw new Error(`Unknown block type: ${type}`);
  }
}

// A copy needs new ids so its results are not mixed with the original's.
export function copyBlock(block) {
  const copy = structuredClone(block);
  copy.id = newId();
  for (const key of ['options', 'items']) {
    copy[key]?.forEach((item) => {
      const oldId = item.id;
      item.id = newId();
      if (copy.correct === oldId) copy.correct = item.id;
    });
  }
  return copy;
}

export function blockTitle(block) {
  const text = block.heading || block.title || block.question || block.sentence || '';
  return text.trim() || `Untitled ${BLOCK_NAMES[block.type].toLowerCase()}`;
}

const normalise = (text) => String(text).trim().toLowerCase().replace(/\s+/g, ' ');

export function checkAnswer(block, answer) {
  switch (block.type) {
    case 'choice':
      return answer === block.correct;
    case 'blank':
      return block.answers.some((accepted) => normalise(accepted) === normalise(answer));
    case 'order':
      return Array.isArray(answer)
        && answer.length === block.items.length
        && block.items.every((item, index) => item.id === answer[index]);
    case 'code':
      return Number(answer?.total) > 0 && answer.passed === answer.total;
    default:
      return false;
  }
}

export function youtubeId(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    let id = null;
    if (host === 'youtu.be') id = parsed.pathname.slice(1);
    if (host === 'youtube.com') id = parsed.searchParams.get('v') ?? parsed.pathname.match(/^\/embed\/([^/]+)/)?.[1];
    return /^[\w-]{11}$/.test(id ?? '') ? id : null;
  } catch {
    return null;
  }
}

export const isImageUrl = (url) => /^\/uploads\/[\w-]+\.(png|jpg|webp)$/.test(url) || /^https:\/\/\S+$/.test(url);

function blockProblems(block) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(message); };
  const filled = (value) => Boolean(value?.trim());
  switch (block.type) {
    case 'text':
      need(filled(block.heading) || filled(block.body), 'Add a heading or some text.');
      if (filled(block.image.url)) {
        need(isImageUrl(block.image.url), 'The image link must start with https://.');
        need(filled(block.image.alt), 'Describe the image for students who cannot see it.');
      }
      break;
    case 'video':
      need(filled(block.title), 'Give the video a title.');
      need(youtubeId(block.url) || /^https:\/\/\S+\.mp4(\?\S*)?$/i.test(block.url), 'Use a YouTube link or an https link to an MP4.');
      need(filled(block.transcript), 'Add a transcript.');
      break;
    case 'choice':
      need(filled(block.question), 'Write the question.');
      need(block.options.every((o) => filled(o.text)), 'Fill in every option.');
      need(block.options.some((o) => o.id === block.correct), 'Mark the correct option.');
      break;
    case 'blank':
      need(block.sentence.split('___').length === 2, 'Use ___ once to show where the blank goes.');
      need(block.answers.some(filled), 'Add at least one accepted answer.');
      break;
    case 'order':
      need(filled(block.question), 'Write the instruction.');
      need(block.items.every((item) => filled(item.text)), 'Fill in every item.');
      break;
    case 'code':
      need(filled(block.question), 'Describe the task.');
      need(block.tests.length > 0 && block.tests.every((t) => filled(t.call) && isJson(t.expected)), 'Each test needs a call and an expected value, such as 5 or "hello".');
      break;
  }
  return problems;
}

function isJson(text) {
  try { JSON.parse(text); return true; } catch { return false; }
}

export function publishProblems({ title, blocks }) {
  const problems = [];
  if (!title.trim()) problems.push({ blockId: null, message: 'Give the lesson a title.' });
  if (blocks.length === 0) problems.push({ blockId: null, message: 'Add at least one block.' });
  blocks.forEach((block, index) => {
    for (const message of blockProblems(block)) {
      problems.push({ blockId: block.id, message: `Block ${index + 1}: ${message}` });
    }
  });
  return problems;
}
