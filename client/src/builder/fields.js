import { newId } from '../../../shared/blocks.js';
import { api } from '../shared/api.js';
import { h } from '../shared/dom.js';

let count = 0;

function fit(area) {
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight}px`;
}
export const fitAll = (root) => root.querySelectorAll('textarea').forEach(fit);

// Each block type lists its editable parts. `edit` sends the change to the store.
export function blockFields(block, { edit, rebuild }) {
  const text = (label, value, onChange, { className = '', key = label, extra = false, placeholder = '' } = {}) => {
    const id = `field-${count += 1}`;
    const area = h('textarea', { id, rows: 1, class: className, value: value ?? '', placeholder, dataset: { key }, oninput() { fit(area); onChange(area.value, key); } });
    return h('div', { class: `edit-field${extra ? ' extra' : ''}` }, h('label', { for: id }, label), area);
  };
  const prop = (label, name, options) => text(label, block[name], (value) => edit({ [name]: value }, name), { key: name, ...options });
  const explanation = () => prop('Explanation after answering', 'explanation', { extra: true });

  // Lists change while typing, so always read the newest copy.
  const listEditor = (name, { label, min, max, make, row }) => h('div', { class: 'list-editor' },
    block[name].map((item, index) => h('div', { class: 'list-row' }, row(item, index),
      block[name].length > min && h('button', { class: 'icon-button extra', 'aria-label': `Remove ${label} ${index + 1}`, onclick: () => rebuild((current) => ({ [name]: current[name].toSpliced(index, 1) })) }, '×'))),
    block[name].length < max && h('button', { class: 'link extra', onclick: () => rebuild((current) => ({ [name]: [...current[name], make()] })) }, `Add ${label}`));
  const setItem = (name, index, changes, key) => edit((current) => ({ [name]: current[name].with(index, { ...current[name][index], ...changes }) }), key);
  const newItem = () => ({ id: newId(), text: '' });

  switch (block.type) {
    case 'text':
      return [prop('Heading', 'heading', { className: 'display' }), prop('Text', 'body'), imageFields()];
    case 'video':
      return [prop('Title', 'title', { className: 'display' }), prop('YouTube or MP4 link', 'url'), prop('Transcript', 'transcript', { extra: true }),
        h('label', { class: 'edit-field extra' }, 'Length in seconds', h('input', { type: 'number', min: 1, max: 7200, value: block.seconds, dataset: { key: 'seconds' }, oninput(event) { const seconds = Math.round(event.target.valueAsNumber); if (seconds >= 1 && seconds <= 7200) edit({ seconds }, 'seconds'); } }))];
    case 'choice':
      return [prop('Question', 'question', { className: 'display' }),
        listEditor('options', { label: 'option', min: 2, max: 5, make: newItem, row: (option, index) => [
          h('input', { type: 'radio', name: `correct-${block.id}`, checked: option.id === block.correct, 'aria-label': `Option ${index + 1} is correct`, onchange: () => edit({ correct: option.id }) }),
          text(`Option ${index + 1}`, option.text, (value, key) => setItem('options', index, { text: value }, key), { key: `option-${index}` })] }),
        explanation()];
    case 'blank':
      return [prop('Sentence, with ___ for the blank', 'sentence', { className: 'display' }),
        text('Accepted answers, one on each line', block.answers.join('\n'), (value, key) => edit({ answers: value.split('\n').slice(0, 10) }, key), { key: 'answers' }), explanation()];
    case 'order':
      return [prop('Instruction', 'question', { className: 'display' }), h('p', { class: 'hint' }, 'Write the items in the correct order. Students see them mixed up.'),
        listEditor('items', { label: 'item', min: 3, max: 6, make: newItem, row: (item, index) => text(`Item ${index + 1}`, item.text, (value, key) => setItem('items', index, { text: value }, key), { key: `item-${index}` }) }), explanation()];
    case 'code':
      return [prop('Task', 'question', { className: 'display' }), prop('Starter code', 'starter', { className: 'mono' }),
        listEditor('tests', { label: 'test', min: 1, max: 5, make: () => ({ call: '', expected: '' }), row: (test, index) => [
          text(`Test ${index + 1} runs`, test.call, (value, key) => setItem('tests', index, { call: value }, key), { key: `call-${index}`, className: 'mono', placeholder: 'add(2, 3)' }),
          text('and expects', test.expected, (value, key) => setItem('tests', index, { expected: value }, key), { key: `expected-${index}`, className: 'mono', placeholder: '5' })] }), explanation()];
  }

  function imageFields() {
    const image = (changes, key) => edit((current) => ({ image: { ...current.image, ...changes } }), key);
    const error = h('p', { class: 'error', role: 'alert' });
    return h('div', { class: 'image-fields' },
      block.image.url && h('img', { src: block.image.url, alt: block.image.alt }),
      text('Image link', block.image.url, (value, key) => image({ url: value }, key), { key: 'image-url', extra: true }),
      text('Image description', block.image.alt, (value, key) => image({ alt: value }, key), { key: 'image-alt', extra: true }),
      h('label', { class: 'edit-field extra' }, 'Or upload an image, up to 2 MB', h('input', {
        type: 'file', accept: 'image/png,image/jpeg,image/webp',
        async onchange(event) {
          const [file] = event.target.files;
          if (!file) return;
          if (file.size > 2 * 1024 * 1024) { error.textContent = 'That image is over 2 MB.'; return; }
          try {
            const { url } = await api('/uploads', { method: 'POST', raw: file });
            rebuild((current) => ({ image: { ...current.image, url } }));
          } catch (problem) { error.textContent = problem.message; }
        },
      })), error);
  }
}
