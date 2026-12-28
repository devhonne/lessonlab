import { h } from '../shared/dom.js';

const SIZES = [['Phone', 375], ['Tablet', 768], ['Laptop', 1280]];

// An iframe has its own width, so the lesson's real media queries apply.
export function openPreview(lesson) {
  let width = 375;
  const frame = h('iframe', { src: '/learn.html?preview=1', title: 'Lesson preview' });
  const stage = h('div', { class: 'preview-stage' }, frame);
  const buttons = SIZES.map(([name, size]) => h('button', { class: 'segment', type: 'button', onclick: () => { width = size; resize(); } }, `${name} ${size}`));

  function resize() {
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(SIZES[index][1] === width)));
    const scale = Math.min(1, stage.clientWidth / width);
    const height = stage.clientHeight / scale;
    Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, marginLeft: `${Math.max(0, (stage.clientWidth - width * scale) / 2)}px` });
  }
  const send = (event) => {
    if (event.source === frame.contentWindow && event.origin === location.origin && event.data === 'preview-ready') {
      frame.contentWindow.postMessage({ preview: lesson }, location.origin);
    }
  };
  const dialog = h('dialog', { class: 'preview', 'aria-label': 'Preview' },
    h('div', { class: 'preview-bar' }, h('div', { class: 'segments' }, buttons), h('button', { class: 'button quiet', onclick: () => dialog.close() }, 'Close preview')), stage);
  addEventListener('message', send);
  addEventListener('resize', resize);
  dialog.addEventListener('close', () => { removeEventListener('message', send); removeEventListener('resize', resize); dialog.remove(); });
  document.body.append(dialog);
  dialog.showModal();
  resize();
}
