import { h } from '../shared/dom.js';

const KEY = 'lessonlab-reading';
const SIZES = [['Normal', 1], ['Large', 1.2], ['Largest', 1.45]];

function load() {
  try { return { size: 1, contrast: false, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { size: 1, contrast: false }; }
}

export function readingSettings() {
  const settings = load();
  const apply = () => {
    document.documentElement.style.setProperty('--reading', settings.size);
    document.documentElement.toggleAttribute('data-contrast', settings.contrast);
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private browsing */ }
  };
  apply();
  return h('details', { class: 'settings' }, h('summary', {}, 'Reading settings'), h('div', { class: 'settings-panel' },
    h('fieldset', {}, h('legend', {}, 'Text size'), SIZES.map(([name, size]) => h('label', {}, h('input', { type: 'radio', name: 'size', checked: settings.size === size, onchange() { settings.size = size; apply(); } }), name))),
    h('label', {}, h('input', { type: 'checkbox', checked: settings.contrast, onchange(event) { settings.contrast = event.target.checked; apply(); } }), 'High contrast')));
}
