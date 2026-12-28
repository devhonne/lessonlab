import '../styles/base.css';
import '../styles/library.css';
import { SUBJECTS } from '../../../shared/blocks.js';
import { api, isDemo, joinLink } from '../shared/api.js';
import { askDialog, h, subjectShape } from '../shared/dom.js';

const app = document.querySelector('#app');

// Only follow links inside this site after login.
function nextPage() {
  const next = new URLSearchParams(location.search).get('next');
  if (!next) return null;
  const url = new URL(next, location.origin);
  return url.origin === location.origin && /\/(builder|insights)\.html$/.test(url.pathname) ? url.pathname + url.search : null;
}

function field(label, props) {
  return h('label', { class: 'field' }, h('span', {}, label), h('input', props));
}

function showLogin(signup = false) {
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', {
    class: 'login-form',
    async onsubmit(event) {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      error.textContent = '';
      try {
        const { teacher } = await api(signup ? '/auth/signup' : '/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
        const next = nextPage();
        if (next) location.href = next;
        else await showLibrary(teacher);
      } catch (problem) {
        error.textContent = problem.message;
        button.disabled = false;
      }
    },
  },
  signup && field('Your name', { name: 'name', autocomplete: 'name', required: true, maxlength: 80 }),
  field('Email', { name: 'email', type: 'email', autocomplete: 'email', required: true }),
  field('Password', { name: 'password', type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true, minlength: signup ? 10 : undefined }),
  signup && h('p', { class: 'hint' }, 'Use at least 10 characters.'),
  error,
  h('button', { class: 'button' }, signup ? 'Create account' : 'Log in'));

  app.replaceChildren(
    h('header', { class: 'site-head' }, h('a', { class: 'brand', href: './' }, 'LessonLab')),
    h('main', { class: 'login' },
      h('h1', {}, signup ? 'Create your account' : 'Welcome back'),
      form,
      h('p', {}, signup ? 'Already have an account? ' : 'New here? ',
        h('button', { class: 'link', onclick: () => showLogin(!signup) }, signup ? 'Log in' : 'Create an account'))));
}

async function newLesson() {
  const title = h('input', { name: 'title', required: true, maxlength: 120 });
  const subject = h('select', { name: 'subject' }, SUBJECTS.map((name) => h('option', {}, name)));
  const answer = await askDialog({
    title: 'New lesson',
    body: h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', {}, 'Title'), title), h('label', { class: 'field' }, h('span', {}, 'Subject'), subject)),
    buttons: [{ label: 'Create lesson', value: 'create' }],
  });
  if (answer !== 'create') return;
  const { lesson } = await api('/lessons', { method: 'POST', body: { title: title.value, subject: subject.value } });
  location.href = `builder.html?id=${lesson.id}`;
}

function lessonPanel(lesson, act) {
  const published = lesson.publishedVersion !== null;
  return h('li', { class: 'lesson', dataset: { subject: lesson.subject } },
    h('div', { class: 'lesson-top' }, h('span', {}, lesson.subject), subjectShape(lesson.subject)),
    h('h2', {}, h('a', { href: `builder.html?id=${lesson.id}` }, lesson.title || 'Untitled lesson')),
    h('p', {}, `${lesson.blockCount} ${lesson.blockCount === 1 ? 'block' : 'blocks'}, ${published ? `version ${lesson.publishedVersion} published` : 'draft'}`),
    published && h('p', { class: 'code-line' }, 'Join code ', h('a', { href: joinLink(lesson.joinCode) }, lesson.joinCode)),
    h('div', { class: 'lesson-actions' },
      published && h('a', { class: 'button', href: `insights.html?id=${lesson.id}` }, 'Confusion map'),
      h('button', { class: 'button plain', 'aria-label': `Duplicate ${lesson.title}`, onclick: () => act(() => api(`/lessons/${lesson.id}/duplicate`, { method: 'POST' })) }, 'Duplicate'),
      h('button', {
        class: 'button plain', 'aria-label': `Delete ${lesson.title}`,
        async onclick() {
          const answer = await askDialog({ title: 'Delete this lesson?', body: `"${lesson.title}" and all its student results will be deleted. This cannot be undone.`, buttons: [{ label: 'Keep it', value: '', style: 'quiet' }, { label: 'Delete lesson', value: 'delete' }] });
          if (answer === 'delete') await act(() => api(`/lessons/${lesson.id}`, { method: 'DELETE' }));
        },
      }, 'Delete')));
}

async function showLibrary(teacher) {
  const { lessons } = await api('/lessons');
  const error = h('p', { class: 'error', role: 'alert' });
  const act = async (work) => {
    try { await work(); await showLibrary(teacher); } catch (problem) { error.textContent = problem.message; }
  };
  app.replaceChildren(
    h('header', { class: 'site-head' },
      h('a', { class: 'brand', href: './' }, 'LessonLab'),
      h('div', { class: 'row' }, h('span', { class: 'teacher-name' }, teacher.name),
        isDemo
          ? h('button', { class: 'button quiet', async onclick() { await api('/demo/reset', { method: 'POST' }); await showLibrary(teacher); } }, 'Reset demo')
          : h('button', { class: 'button quiet', async onclick() { await api('/auth/logout', { method: 'POST' }); showLogin(); } }, 'Log out'))),
    h('main', { class: 'library' },
      h('div', { class: 'library-head' }, h('h1', {}, 'Your lessons'),
        h('button', { class: 'button', onclick: () => newLesson().catch((problem) => { error.textContent = problem.message; }) }, 'New lesson')),
      error,
      lessons.length
        ? h('ul', { class: 'lessons' }, lessons.map((lesson) => lessonPanel(lesson, act)))
        : h('p', { class: 'lead' }, 'You have no lessons yet. Create one, add a few blocks, and share the link with your class.')));
}

async function start() {
  app.replaceChildren(h('p', { class: 'loading' }, 'Loading your lessons'));
  try {
    const { teacher } = await api('/auth/me');
    await showLibrary(teacher);
  } catch (error) {
    if (error.status === 401) return showLogin();
    app.replaceChildren(h('main', { class: 'login' }, h('h1', {}, 'Lessons did not load'), h('p', {}, error.message), h('button', { class: 'button', onclick: start }, 'Try again')));
  }
}
start();
