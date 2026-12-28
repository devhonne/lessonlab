// Small helper for making elements. Text always goes in as text, never as
// HTML, so a lesson cannot inject scripts into the page.
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === 'dataset') Object.assign(element.dataset, value);
    else if (name === 'value' || name === 'checked') element[name] = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

const SHAPES = {
  Code: 'M50 5a45 45 0 1 0 0 90a45 45 0 1 0 0-90',
  Design: 'M5 47a45 45 0 0 1 90 0zM5 53h90a45 45 0 0 1-90 0',
  Data: 'M8 8h36v36H8zM56 8h36v36H56zM8 56h36v36H8zM56 56h36v36H56z',
  Science: 'M50 4l11 35 35 11-35 11-11 35-11-35-35-11 35-11z',
};

export function subjectShape(subject) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'shape');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', SHAPES[subject]);
  svg.append(path);
  return svg;
}

let live;
export function announce(message) {
  if (!live) {
    live = h('div', { class: 'visually-hidden', role: 'status' });
    document.body.append(live);
  }
  live.textContent = '';
  setTimeout(() => { live.textContent = message; }, 50);
}

// Resolves to the value of the button that was pressed, or '' for Escape.
export function askDialog({ title, body, buttons }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'dialog-title' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'dialog-title' }, title),
        typeof body === 'string' ? h('p', {}, body) : body,
        h('div', { class: 'row end' }, buttons.map(({ label, value, style = '' }) => h('button', { class: `button ${style}`, value }, label)))));
    dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue); });
    document.body.append(dialog);
    dialog.showModal();
  });
}
