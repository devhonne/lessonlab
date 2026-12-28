import { checkAnswer, youtubeId } from '../../../shared/blocks.js';
import { announce, h } from '../shared/dom.js';
import { runCode } from './sandbox.js';

const paragraphs = (text) => text.split(/\n{2,}/).map((part) => h('p', { class: 'prose' }, part));

function shuffled(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  const alreadyRight = list.every((item, index) => item === items[index]);
  return alreadyRight ? [...list.slice(1), list[0]] : list;
}

// Returns the screen for one block. onAnswer runs each time an answer is checked.
export function renderBlock(block, { saved, online, onAnswer, onPlaying }) {
  if (block.type === 'text') {
    return [h('h1', { tabindex: '-1' }, block.heading || 'Read this'), ...paragraphs(block.body),
      block.image.url && h('img', { class: 'lesson-image', src: block.image.url, alt: block.image.alt })];
  }
  if (block.type === 'video') return videoBlock(block, online, onPlaying);

  const feedback = h('div', { class: 'feedback', role: 'status' });
  const showFeedback = (correct, detail) => {
    feedback.className = `feedback ${correct ? 'right' : 'wrong'}`;
    feedback.replaceChildren(h('strong', {}, correct ? 'Correct' : 'Not yet'),
      h('p', {}, detail ?? (correct ? block.explanation : 'Have another look and try again.')));
  };
  const submit = (answer, detail) => {
    const correct = checkAnswer(block, answer);
    showFeedback(correct, detail);
    onAnswer(answer, correct);
  };
  if (saved) showFeedback(saved.correct);

  const heading = block.type === 'blank' ? 'Fill in the blank' : block.question;
  return [h('h1', { tabindex: '-1' }, heading), QUESTIONS[block.type](block, saved?.answer, submit), feedback];
}

const QUESTIONS = {
  choice(block, answer, submit) {
    return h('form', { onsubmit(event) { event.preventDefault(); submit(new FormData(event.target).get('choice')); } },
      h('fieldset', { class: 'choices' }, h('legend', { class: 'visually-hidden' }, block.question),
        block.options.map((option) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'choice', value: option.id, checked: option.id === answer, required: true }), h('span', {}, option.text)))),
      h('button', { class: 'button' }, 'Check answer'));
  },
  blank(block, answer, submit) {
    const [before, after] = block.sentence.split('___');
    return h('form', { onsubmit(event) { event.preventDefault(); submit(new FormData(event.target).get('blank')); } },
      h('p', { class: 'sentence' }, before, h('input', { name: 'blank', 'aria-label': `${before} blank ${after}`, value: answer ?? '', required: true, maxlength: 300, autocomplete: 'off' }), after),
      h('button', { class: 'button' }, 'Check answer'));
  },
  order(block, answer, submit) {
    const byId = new Map(block.items.map((item) => [item.id, item]));
    let items = answer ? answer.map((id) => byId.get(id)) : shuffled(block.items);
    const list = h('ol', { class: 'order-list' });
    const move = (from, to, label) => {
      items = items.toSpliced(from, 1).toSpliced(to, 0, items[from]);
      draw();
      const row = list.children[to];
      (row.querySelector(`[data-move="${label}"]:not(:disabled)`) ?? row.querySelector('button:not(:disabled)')).focus();
      announce(`${items[to].text}, position ${to + 1} of ${items.length}`);
    };
    const draw = () => list.replaceChildren(...items.map((item, index) => h('li', {}, h('span', {}, item.text),
      h('button', { type: 'button', disabled: index === 0, dataset: { move: 'up' }, 'aria-label': `Move ${item.text} up`, onclick: () => move(index, index - 1, 'up') }, '↑'),
      h('button', { type: 'button', disabled: index === items.length - 1, dataset: { move: 'down' }, 'aria-label': `Move ${item.text} down`, onclick: () => move(index, index + 1, 'down') }, '↓'))));
    draw();
    return h('div', {}, list, h('button', { class: 'button', onclick: () => submit(items.map((item) => item.id)) }, 'Check order'));
  },
  code(block, _answer, submit) {
    const area = h('textarea', { class: 'code-box', 'aria-label': 'Your code', spellcheck: 'false', autocapitalize: 'off', rows: Math.max(7, block.starter.split('\n').length + 3), value: block.starter });
    const button = h('button', {
      class: 'button',
      async onclick() {
        button.disabled = true;
        const { results, error } = await runCode(area.value, block.tests);
        button.disabled = false;
        const failed = results.findIndex((result) => !result.pass);
        const test = block.tests[failed];
        const detail = error ?? (test ? `${test.call} should give ${test.expected}, but it gave ${results[failed].got}.` : undefined);
        submit({ passed: results.filter((result) => result.pass).length, total: block.tests.length }, detail);
      },
    }, 'Run tests');
    return h('div', {}, area, button);
  },
};

function videoBlock(block, online, onPlaying) {
  const id = youtubeId(block.url);
  let player = h('p', { class: 'hint' }, 'You are offline, so read the transcript instead.');
  if (online && id) player = h('iframe', { class: 'video', src: `https://www.youtube-nocookie.com/embed/${id}`, title: block.title, allow: 'fullscreen; encrypted-media; picture-in-picture', allowfullscreen: true });
  else if (online) player = h('video', { class: 'video', src: block.url, controls: true, preload: 'metadata', onplay: () => onPlaying(true), onpause: () => onPlaying(false), onended: () => onPlaying(false) });
  return [h('h1', { tabindex: '-1' }, block.title), player, h('details', { open: !online }, h('summary', {}, 'Transcript'), ...paragraphs(block.transcript))];
}

export function spokenText(block) {
  const options = (block.options ?? []).map((item) => item.text);
  return [block.heading, block.body, block.title, block.transcript, block.question, block.sentence?.replace('___', 'blank'), ...options].filter(Boolean).join('. ');
}
