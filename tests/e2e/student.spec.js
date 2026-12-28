import { expect, test } from '@playwright/test';
import { begin, blankBlock, demoLesson, publishedLesson, textBlock } from './helpers.js';

test('a lesson can be finished offline and is counted once', async ({ page, context }) => {
  const lesson = await publishedLesson(page, [textBlock('Start here'), blankBlock()]);
  await begin(page, lesson);
  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.locator('html[data-offline-ready]')).toBeAttached();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox').fill('5');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByText('Not yet')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Fill in the blank' })).toBeVisible();
  await page.getByRole('textbox').fill('4');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByText('Two pairs make four.')).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('You got 0 of 1 questions right the first time.')).toBeVisible();
  await expect(page.getByText('Offline, progress is saved on this device')).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText('All progress synced')).toBeVisible();
  const read = async () => (await page.request.get(`/api/lessons/${lesson.id}/insights`)).json();
  const results = await read();
  expect([results.started, results.finished]).toEqual([1, 1]);
  expect(results.blocks[1].counts.wrong).toBe(1);
  await page.reload();
  await expect(page.getByText('Lesson finished')).toBeVisible();
  expect((await read()).started).toBe(1);
});

test('student code runs safely, and an endless loop is stopped', async ({ page }) => {
  await begin(page, await demoLesson(page));
  for (let i = 0; i < 6; i += 1) await page.getByRole('button', { name: 'Next' }).click();
  const code = page.getByLabel('Your code');
  await code.fill('while (true) {}');
  await page.getByRole('button', { name: 'Run tests' }).click();
  await expect(page.getByText(/took too long/)).toBeVisible();
  await code.fill('function makeAdder(n) { return (x) => x - n; }');
  await page.getByRole('button', { name: 'Run tests' }).click();
  await expect(page.getByText('makeAdder(2)(3) should give 5, but it gave 1.')).toBeVisible();
  await code.fill('function makeAdder(n) { fetch("/api/auth/me"); return (x) => x + n; }');
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByRole('button', { name: 'Run tests' }).click();
  await expect(page.getByText('Correct', { exact: true })).toBeVisible();
  expect(requests.filter((url) => url.includes('/auth/me'))).toEqual([]);
});

test('lesson text is never treated as HTML', async ({ page }) => {
  const lesson = await publishedLesson(page, [{ ...textBlock('<img src=x onerror="window.hacked=1">') }]);
  await begin(page, lesson);
  await expect(page.getByRole('heading', { name: '<img src=x' })).toBeVisible();
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});
