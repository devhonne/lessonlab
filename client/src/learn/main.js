import '../styles/base.css';
import '../styles/learn.css';
import { blockTitle, isQuestion, newId } from '../../../shared/blocks.js';
import { api } from '../shared/api.js';
import { h, subjectShape } from '../shared/dom.js';
import { renderBlock, spokenText } from './blocks.js';
import { createClock } from './clock.js';
import { keepForOffline } from './offline.js';
import { loadSandbox } from './sandbox.js';
import { readingSettings } from './settings.js';
import { openStorage } from './storage.js';
import { createSync } from './sync.js';

const app = document.querySelector('#app');
const params = new URLSearchParams(location.search);
const STATUS = {
  synced: 'All progress synced',
  offline: 'Offline, progress is saved on this device',
  saving: 'Saving progress',
  blocked: 'Saved on this device, but the server did not accept it',
};
const settings = readingSettings();
const canSpeak = 'speechSynthesis' in window;

const frame = (lesson, content, progress) => {
  app.dataset.subject = lesson.subject;
  document.title = `${lesson.title} | LessonLab`;
  app.replaceChildren(h('header', {}, h('div', { class: 'learn-head' }, h('span', { class: 'learn-title' }, lesson.title), settings), progress ?? ''), ...content);
};

function showMessage(title, text, action) {
  app.replaceChildren(h('main', { class: 'message' }, h('h1', {}, title), h('p', { class: 'lead' }, text), action));
}

// The player knows nothing about storage. It reports what happened through
// `record`, which lets the teacher's preview use it without saving anything.
function createPlayer({ lesson, state, record, clock, footer, onRestart }) {
  const { blocks } = lesson;

  function show(index, moveFocus = true) {
    clock.flush();
    if (canSpeak) speechSynthesis.cancel();
    state.index = index;
    const block = blocks[index];
    record('view', block.id, {});
    clock.setPlaying(false);

    const last = index === blocks.length - 1;
    const content = renderBlock(block, {
      saved: state.answers[block.id],
      online: navigator.onLine,
      onPlaying: (value) => clock.setPlaying(value),
      onAnswer(answer, correct) {
        const first = state.answers[block.id]?.firstCorrect ?? correct;
        state.answers[block.id] = { answer, correct, firstCorrect: first };
        record('answer', block.id, { answer });
      },
    }).filter(Boolean);
    const progress = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Lesson progress', 'aria-valuemin': '0', 'aria-valuemax': String(blocks.length), 'aria-valuenow': String(index + 1) }, h('span'));
    progress.firstChild.style.width = `${((index + 1) / blocks.length) * 100}%`;

    const speak = canSpeak && h('button', {
      class: 'link',
      onclick() {
        if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
        const speech = new SpeechSynthesisUtterance(spokenText(block));
        speech.onend = () => { speak.textContent = 'Read aloud'; };
        speech.onerror = speech.onend;
        speak.textContent = 'Stop reading';
        speechSynthesis.speak(speech);
      },
    }, 'Read aloud');

    frame(lesson, [
      h('main', { class: 'learn' }, h('div', { class: 'learn-meta' }, h('span', {}, `${index + 1} of ${blocks.length}`), speak), h('div', { class: 'learn-block' }, content)),
      h('footer', { class: 'learn-foot' }, footer, h('div', { class: 'learn-nav' },
        h('button', { class: 'button quiet', disabled: index === 0, onclick: () => show(index - 1) }, 'Back'),
        h('button', { class: 'button', onclick: () => (last ? finish() : show(index + 1)) }, last ? 'Finish' : 'Next')))], progress);
    scrollTo(0, 0);
    if (moveFocus) content[0].focus();
  }

  function finish() {
    clock.stop();
    if (canSpeak) speechSynthesis.cancel();
    if (!state.finished) { state.finished = true; record('complete', blocks.at(-1).id, {}); }
    showFinish();
  }

  function showFinish() {
    const questions = blocks.filter(isQuestion);
    const right = questions.filter((block) => state.answers[block.id]?.firstCorrect);
    const review = questions.filter((block) => !state.answers[block.id]?.firstCorrect);
    frame(lesson, [h('main', { class: 'finish' }, subjectShape(lesson.subject), h('h1', {}, 'Lesson finished'),
      questions.length > 0 && h('p', { class: 'lead' }, `You got ${right.length} of ${questions.length} questions right the first time.`),
      review.length > 0 && h('div', { class: 'stack' }, h('h2', {}, 'Worth another look'), h('ul', {}, review.map((block) => h('li', {}, h('button', { class: 'link', onclick: () => show(blocks.indexOf(block)) }, blockTitle(block)))))),
      onRestart && h('button', { class: 'button', onclick: onRestart }, 'Start again')), h('footer', { class: 'learn-foot' }, footer)]);
  }
  return { show, showFinish };
}

function watchActivity(clock) {
  for (const name of ['pointerdown', 'keydown', 'scroll', 'pointermove']) addEventListener(name, () => clock.active(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clock.stop(); else clock.active(); });
  addEventListener('pagehide', () => clock.stop());
  // Clicks inside a YouTube frame are invisible to this page, but focus moves into it.
  addEventListener('blur', () => { if (document.activeElement?.matches('iframe.video')) clock.setPlaying(true); });
}

function preview() {
  document.querySelector('.demo-note')?.remove();
  addEventListener('message', ({ source, origin, data }) => {
    if (source !== parent || origin !== location.origin || !data?.preview) return;
    const { preview: lesson } = data;
    if (!lesson.blocks.length) return showMessage('Nothing to preview', 'Add a block to see it here.');
    const clock = { flush() {}, stop() {}, setPlaying() {} };
    createPlayer({ lesson, state: { index: 0, answers: {} }, record() {}, clock, footer: h('span', { class: 'sync-status' }, 'Preview, nothing is saved') }).show(0, false);
  });
  parent.postMessage('preview-ready', location.origin);
}

async function start() {
  const code = (params.get('code') ?? '').toUpperCase();
  const storage = await openStorage();
  let record = await storage.loadLesson(code);

  const status = h('span', { class: 'sync-status', role: 'status' });
  const setStatus = (name) => { if (status.textContent !== STATUS[name]) status.textContent = STATUS[name]; };
  const { sync } = createSync({ storage, send: api, onStatus: setStatus });
  addEventListener('online', sync);
  addEventListener('offline', () => setStatus('offline'));

  // Someone in the middle of a lesson stays on the version they started.
  if (!record?.state || record.state.finished) {
    try {
      const latest = await api(`/join/${encodeURIComponent(code)}`);
      if (latest.versionId !== record?.versionId) record = { code, versionId: latest.versionId, lesson: latest.content, state: null };
      await storage.saveLesson(record);
    } catch (error) {
      if (!record) {
        const missing = error.status === 404;
        return showMessage(missing ? 'We could not find that lesson' : 'This lesson did not load', missing ? 'Check the code with your teacher.' : 'Connect to the internet and open it once. After that it works offline.',
          h('a', { class: 'button', href: missing ? './' : location.href }, missing ? 'Enter another code' : 'Try again'));
      }
    }
  }
  const { lesson } = record;
  if (lesson.blocks.some((block) => block.type === 'code')) loadSandbox();

  let writes = Promise.resolve();
  const saveEvent = (type, blockId, payload) => {
    const { state } = record;
    const event = { id: newId(), attemptId: state.attemptId, blockId, sequence: state.sequence, type, payload, clientTime: new Date().toISOString() };
    state.sequence += 1;
    if (navigator.onLine) setStatus('saving');
    const copy = structuredClone(record);
    writes = writes.then(() => storage.saveWithEvent(copy, event)).then(sync).catch(() => { status.textContent = 'This browser could not save your progress'; });
  };
  const clock = createClock({ onTime: (seconds) => saveEvent('active_time', lesson.blocks[record.state.index].id, { seconds }) });

  function play() {
    const player = createPlayer({ lesson, state: record.state, record: saveEvent, clock, footer: status, onRestart: () => { showStart(); } });
    if (record.state.finished) player.showFinish();
    else player.show(record.state.index);
    sync();
  }

  function showStart() {
    const button = h('button', { class: 'button' }, 'Start lesson');
    frame(lesson, [h('main', { class: 'start' }, subjectShape(lesson.subject), h('h1', {}, lesson.title), h('p', { class: 'lead' }, `${lesson.blocks.length} short steps`),
      h('form', {
        class: 'stack',
        async onsubmit(event) {
          event.preventDefault();
          button.disabled = true;
          const nickname = new FormData(event.target).get('nickname').trim();
          if (!nickname) { button.disabled = false; return; }
          const bytes = crypto.getRandomValues(new Uint8Array(32));
          const token = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
          const attempt = { id: newId(), token, versionId: record.versionId, nickname, registered: false };
          await storage.saveAttempt(attempt);
          record.state = { attemptId: attempt.id, index: 0, sequence: 0, answers: {}, finished: false };
          watch();
          play();
        },
      }, h('label', { class: 'field' }, h('span', {}, 'Choose a nickname'), h('input', { name: 'nickname', required: true, maxlength: 40, autocomplete: 'off' })),
      h('p', { class: 'hint' }, 'Your nickname, answers and time on each step are shared with your teacher.'), button))]);
  }

  let watching = false;
  const watch = () => { if (!watching) { watching = true; watchActivity(clock); } };
  if (record.state) { watch(); play(); } else showStart();

  keepForOffline(lesson)
    .then((ready) => { if (ready) document.documentElement.dataset.offlineReady = 'true'; })
    .catch((error) => console.warn('This lesson was not saved for offline use', error));
}

app.replaceChildren(h('p', { class: 'loading' }, 'Opening the lesson'));
if (params.has('preview') && parent !== window) preview();
else start().catch(() => showMessage('This lesson did not open', 'Your browser may be blocking storage. Turn off private browsing and try again.'));
