import { h } from './dom.js';

const TICKS_PER_BLOCK = 8;

// The confusion ruler: fine ticks with one tall mark for each block.
// It is a slider, so arrow keys and screen readers work as well as dragging.
export function createRuler({ items, selected = 0, onSelect }) {
  let current = selected;
  const pointer = h('div', { class: 'ruler-pointer', 'aria-hidden': 'true' });
  const track = h('div', { class: 'ruler-track', 'aria-hidden': 'true' });
  const marks = items.map((item, index) => {
    const mark = h('span', { class: `ruler-mark${item.score === null ? ' unknown' : ''}` });
    mark.style.setProperty('--at', (index + 0.5) / items.length);
    mark.style.setProperty('--score', (item.score ?? 0) / 100);
    return mark;
  });
  for (let tick = 0; tick < items.length * TICKS_PER_BLOCK; tick += 1) {
    const line = h('span', { class: 'ruler-tick' });
    line.style.setProperty('--at', (tick + 0.5) / (items.length * TICKS_PER_BLOCK));
    track.append(line);
  }
  track.append(...marks);

  const element = h('div', {
    class: 'ruler', role: 'slider', tabindex: '0', 'aria-label': 'Lesson block',
    'aria-valuemin': '1', 'aria-valuemax': String(items.length),
  }, track, pointer);

  function show(index) {
    current = Math.max(0, Math.min(items.length - 1, index));
    const { label, score } = items[current];
    element.setAttribute('aria-valuenow', String(current + 1));
    element.setAttribute('aria-valuetext', `Block ${current + 1}, ${label}, ${score === null ? 'not enough data' : `possible confusion ${score} out of 100`}`);
    element.style.setProperty('--at', (current + 0.5) / items.length);
    marks.forEach((mark, i) => mark.classList.toggle('current', i === current));
  }
  function choose(index) {
    const before = current;
    show(index);
    if (current !== before) onSelect(current);
  }
  const fromPointer = (event) => {
    const box = track.getBoundingClientRect();
    choose(Math.floor(((event.clientX - box.left) / box.width) * items.length));
  };

  element.addEventListener('pointerdown', (event) => { element.setPointerCapture(event.pointerId); fromPointer(event); });
  element.addEventListener('pointermove', (event) => { if (element.hasPointerCapture(event.pointerId)) fromPointer(event); });
  element.addEventListener('keydown', (event) => {
    const target = { ArrowRight: current + 1, ArrowUp: current + 1, ArrowLeft: current - 1, ArrowDown: current - 1, Home: 0, End: items.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    choose(target);
  });
  show(current);
  return { element, show };
}
