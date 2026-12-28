import { newId } from '../../../shared/blocks.js';

let frame;
let ready;

// The iframe is loaded at the start of a lesson so it is there offline too.
export function loadSandbox() {
  if (ready) return ready;
  frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.title = 'Code runner';
  frame.hidden = true;
  ready = new Promise((resolve) => { frame.addEventListener('load', resolve, { once: true }); });
  frame.src = '/sandbox.html';
  document.body.append(frame);
  return ready;
}

export async function runCode(code, tests) {
  await loadSandbox();
  return new Promise((resolve) => {
    const id = newId();
    const finish = (result) => { clearTimeout(timer); removeEventListener('message', receive); resolve(result); };
    const receive = ({ source, data }) => {
      if (source !== frame.contentWindow || data?.id !== id) return;
      if (typeof data.error === 'string') return finish({ error: data.error.slice(0, 500), results: [] });
      const valid = Array.isArray(data.results) && data.results.length === tests.length;
      if (!valid) return finish({ error: 'Your code could not be checked.', results: [] });
      finish({ results: data.results.map((item) => ({ pass: item?.pass === true, got: String(item?.got).slice(0, 200) })) });
    };
    const timer = setTimeout(() => finish({ error: 'The code runner did not answer. Reload the page and try again.', results: [] }), 5000);
    addEventListener('message', receive);
    frame.contentWindow.postMessage({ id, code, tests }, '*');
  });
}
