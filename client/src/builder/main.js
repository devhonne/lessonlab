import '../styles/base.css';
import '../styles/builder.css';
import { BLOCK_NAMES, SUBJECTS, blockTitle, copyBlock, createBlock, publishProblems } from '../../../shared/blocks.js';
import { api, goToLogin } from '../shared/api.js';
import { announce, askDialog, h } from '../shared/dom.js';
import { createAutosave } from './autosave.js';
import { enableDrag } from './drag.js';
import { blockFields, fitAll } from './fields.js';
import { openPreview } from './preview.js';
import { createStore } from './store.js';

const app = document.querySelector('#app');
const id = new URLSearchParams(location.search).get('id');

function startBuilder(loaded) {
  const { title, subject, blocks, revision, joinCode } = loaded;
  const store = createStore({ title, subject, blocks });
  let selected = blocks[0]?.id ?? null;

  const status = h('span', { class: 'save-status', role: 'status' }, 'Saved');
  const autosave = createAutosave({
    id, revision, getLesson: () => store.lesson,
    onStatus: (message) => { if (status.textContent !== message) status.textContent = message; },
    onConflict: resolveConflict,
  });

  const undo = h('button', { class: 'button quiet', onclick: () => store.undo() }, 'Undo');
  const redo = h('button', { class: 'button quiet', onclick: () => store.redo() }, 'Redo');
  const titleBox = h('input', { class: 'title-box', 'aria-label': 'Lesson title', maxlength: 120, oninput: () => store.run({ type: 'details', changes: { title: titleBox.value } }, 'title') });
  const subjectBox = h('select', { 'aria-label': 'Subject', onchange: () => store.run({ type: 'details', changes: { subject: subjectBox.value } }) }, SUBJECTS.map((name) => h('option', {}, name)));
  const problems = h('div', { class: 'problems', role: 'alert' });
  const list = h('ol', { class: 'blocks' });
  const empty = h('p', { class: 'lead empty' }, 'This lesson is empty. Add a text block to start, then follow it with a question.');

  const move = (blockId, to) => {
    store.run({ type: 'move', id: blockId, to });
    const position = store.lesson.blocks.findIndex((block) => block.id === blockId) + 1;
    announce(`Moved to position ${position} of ${store.lesson.blocks.length}`);
  };

  function blockElement(block, index) {
    const newest = () => store.lesson.blocks.find((item) => item.id === block.id);
    const resolve = (changes) => (typeof changes === 'function' ? changes(newest()) : changes);
    const edit = (changes, key) => store.run({ type: 'update', id: block.id, changes: resolve(changes) }, key ? `${block.id}:${key}` : null);
    const last = store.lesson.blocks.length - 1;
    const tool = (label, action, disabled = false) => h('button', { class: 'tool', disabled, dataset: { tool: label }, onclick: action }, label);
    return h('li', { class: 'block', dataset: { id: block.id, type: block.type }, onfocusin: () => select(block.id), onpointerdown: () => select(block.id) },
      h('div', { class: 'block-head' },
        h('span', { class: 'drag-handle', 'aria-hidden': 'true', title: 'Drag to move' }),
        h('span', { class: 'block-kind' }, `${index + 1}. ${BLOCK_NAMES[block.type]}`),
        h('div', { class: 'toolbar', role: 'group', 'aria-label': `Block ${index + 1} actions` },
          tool('Move up', () => move(block.id, index - 1), index === 0),
          tool('Move down', () => move(block.id, index + 1), index === last),
          tool('Duplicate', () => { const copy = copyBlock(newest()); selected = copy.id; store.run({ type: 'add', index: index + 1, block: copy }); }),
          tool('Delete', () => { selected = (store.lesson.blocks[index + 1] ?? store.lesson.blocks[index - 1])?.id ?? null; store.run({ type: 'remove', id: block.id }); announce('Block deleted. You can undo this.'); }))),
      h('div', { class: 'block-body' }, blockFields(block, { edit, rebuild: (changes) => edit(changes) })));
  }

  function select(blockId) {
    selected = blockId;
    for (const element of list.children) element.classList.toggle('selected', element.dataset.id === blockId);
    fitAll(list);
  }

  // Remember which box had the cursor so rebuilding the list does not lose it.
  function focusedField() {
    const active = document.activeElement;
    const key = active?.dataset.key ?? active?.dataset.tool;
    return key && list.contains(active) ? { blockId: active.closest('.block').dataset.id, key, kind: active.dataset.key ? 'key' : 'tool' } : null;
  }

  function render() {
    const focus = focusedField();
    const { lesson } = store;
    if (titleBox.value !== lesson.title) titleBox.value = lesson.title;
    subjectBox.value = lesson.subject;
    app.dataset.subject = lesson.subject;
    list.replaceChildren(...lesson.blocks.map(blockElement));
    empty.hidden = lesson.blocks.length > 0;
    if (!lesson.blocks.some((block) => block.id === selected)) selected = lesson.blocks[0]?.id ?? null;
    select(selected);
    if (focus) {
      const block = list.querySelector(`[data-id="${focus.blockId}"]`);
      const target = block?.querySelector(`[data-${focus.kind}="${focus.key}"]:not(:disabled)`) ?? block?.querySelector('.tool:not(:disabled)');
      target?.focus();
    }
  }

  const updateButtons = () => { undo.disabled = !store.canUndo; redo.disabled = !store.canRedo; };
  store.subscribe((_lesson, { source }) => {
    // While typing, the text box already shows the change.
    if (source !== 'typing') render();
    updateButtons();
    autosave.changed();
  });

  function addBlock(type) {
    const at = store.lesson.blocks.findIndex((block) => block.id === selected) + 1 || store.lesson.blocks.length;
    const block = createBlock(type);
    selected = block.id;
    store.run({ type: 'add', index: at, block });
    const element = list.querySelector(`[data-id="${block.id}"]`);
    element.scrollIntoView({ block: 'center' });
    element.querySelector('textarea').focus();
  }

  function showProblems(found) {
    problems.replaceChildren(h('h2', {}, 'Fix these before publishing'),
      h('ul', {}, found.map(({ blockId, message }) => h('li', {}, h('button', {
        class: 'link',
        onclick() {
          if (!blockId) { titleBox.focus(); return; }
          select(blockId);
          list.querySelector(`[data-id="${blockId}"] textarea`)?.focus();
        },
      }, message)))));
    problems.scrollIntoView({ block: 'center' });
  }

  async function publish() {
    const found = publishProblems(store.lesson);
    if (found.length) return showProblems(found);
    problems.replaceChildren();
    publishButton.disabled = true;
    try {
      if (!await autosave.saveNow()) return;
      const { version } = await api(`/lessons/${id}/publish`, { method: 'POST' });
      const link = `${location.origin}/join/${joinCode}`;
      const answer = await askDialog({
        title: `Version ${version.number} is live`,
        body: h('div', { class: 'stack' }, h('p', {}, 'Students can open this link or type the code.'), h('p', { class: 'share-link' }, link), h('p', { class: 'join-code' }, joinCode)),
        buttons: [{ label: 'Close', value: '', style: 'quiet' }, { label: 'Copy link', value: 'copy' }],
      });
      if (answer === 'copy') {
        try { await navigator.clipboard.writeText(link); announce('Link copied'); } catch { problems.replaceChildren(h('p', {}, `Copy this link yourself: ${link}`)); }
      }
    } catch (error) {
      if (error.details?.problems) showProblems(error.details.problems);
      else problems.replaceChildren(h('p', { class: 'error' }, error.message));
    } finally { publishButton.disabled = false; }
  }

  async function resolveConflict() {
    const answer = await askDialog({
      title: 'This lesson changed somewhere else',
      body: 'Another tab or device saved a newer draft. You can load it, or keep your work as a separate lesson.',
      buttons: [{ label: 'Load the newer draft', value: 'load', style: 'quiet' }, { label: 'Save mine as a copy', value: 'copy' }],
    });
    if (answer === 'copy') {
      try {
        const { lesson } = await api('/lessons', { method: 'POST', body: { ...store.lesson, title: `${store.lesson.title} (my copy)`.slice(0, 120) } });
        location.href = `/builder.html?id=${lesson.id}`;
      } catch (error) { problems.replaceChildren(h('p', { class: 'error' }, error.message)); }
    } else if (answer === 'load') location.reload();
  }

  const publishButton = h('button', { class: 'button', onclick: publish }, 'Publish');
  app.replaceChildren(
    h('header', { class: 'builder-head' },
      h('a', { class: 'brand', href: '/library.html' }, 'LessonLab'),
      h('div', { class: 'title-row' }, titleBox, subjectBox),
      h('div', { class: 'row builder-actions' }, status, undo, redo,
        h('button', { class: 'button quiet', onclick: () => openPreview(store.lesson) }, 'Preview'), publishButton)),
    h('div', { class: 'builder' },
      h('nav', { class: 'add-list', 'aria-label': 'Add a block' }, h('h2', {}, 'Add'),
        Object.entries(BLOCK_NAMES).map(([type, name]) => h('button', { onclick: () => addBlock(type) }, name))),
      h('main', { class: 'canvas' }, h('h1', { class: 'visually-hidden' }, 'Lesson builder'), problems, empty, list)));

  enableDrag(list, { onDrop: move });
  addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) store.redo(); else store.undo();
  });
  addEventListener('beforeunload', (event) => { if (autosave.dirty) event.preventDefault(); });
  document.title = `${blockTitle({ type: 'text', heading: title })} | LessonLab`;
  render();
  updateButtons();
}

async function load() {
  app.replaceChildren(h('p', { class: 'loading' }, 'Opening the lesson'));
  try {
    const { lesson } = await api(`/lessons/${id}`);
    startBuilder(lesson);
  } catch (error) {
    if (error.status === 401) return goToLogin();
    app.replaceChildren(h('main', { class: 'login' }, h('h1', {}, 'This lesson did not open'), h('p', {}, error.message), h('a', { class: 'button', href: '/library.html' }, 'Back to your lessons')));
  }
}
load();
