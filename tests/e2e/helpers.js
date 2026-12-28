import { randomUUID } from 'node:crypto';
import { createBlock } from '../../shared/blocks.js';

export async function login(page) {
  await page.request.post('/api/auth/login', { data: { email: 'demo@example.test', password: 'sample-pass-1' } });
}

export async function newTeacher(page) {
  await page.request.post('/api/auth/signup', { data: { name: 'Asha', email: `${randomUUID()}@example.test`, password: 'long-enough-pass' } });
}

export const textBlock = (heading) => ({ ...createBlock('text'), heading, body: 'Some words to read.' });
export const blankBlock = () => ({ ...createBlock('blank'), sentence: 'Two plus two is ___.', answers: ['4'], explanation: 'Two pairs make four.' });

export async function publishedLesson(page, blocks) {
  await newTeacher(page);
  const { lesson } = await (await page.request.post('/api/lessons', { data: { title: 'Small sums', subject: 'Data', blocks } })).json();
  await page.request.post(`/api/lessons/${lesson.id}/publish`);
  return lesson;
}

export async function demoLesson(page) {
  await login(page);
  const { lessons } = await (await page.request.get('/api/lessons')).json();
  return lessons.find((lesson) => lesson.publishedVersion === 2);
}

export async function begin(page, lesson) {
  await page.goto(`/join/${lesson.joinCode}`);
  await page.getByLabel('Choose a nickname').fill('Ravi');
  await page.getByRole('button', { name: 'Start lesson' }).click();
}
