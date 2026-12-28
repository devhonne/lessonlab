import { expect, test } from '@playwright/test';
import { newTeacher, publishedLesson, textBlock } from './helpers.js';

const headings = (page) => page.locator('.block textarea[data-key="heading"]').evaluateAll((areas) => areas.map((area) => area.value));

test('a teacher builds, previews and publishes a lesson', async ({ page }) => {
  await newTeacher(page);
  await page.goto('/library.html');
  await page.getByRole('button', { name: 'New lesson' }).click();
  await page.getByLabel('Title').fill('Fractions');
  await page.getByRole('button', { name: 'Create lesson' }).click();

  await page.getByRole('navigation').getByRole('button', { name: 'Text' }).click();
  await page.keyboard.type('Halves and quarters');
  await page.getByRole('navigation').getByRole('button', { name: 'Multiple choice' }).click();
  await page.keyboard.type('Which is bigger?');

  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Fix these before publishing')).toBeVisible();
  await page.getByRole('button', { name: /Block 2: Fill in every option/ }).click();
  await page.getByLabel('Option 1', { exact: true }).fill('A half');
  await page.getByLabel('Option 2', { exact: true }).fill('A quarter');
  await page.getByLabel('Option 1 is correct').check();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Preview' }).click();
  const frame = page.frameLocator('iframe[title="Lesson preview"]');
  await expect(frame.getByRole('heading', { name: 'Halves and quarters' })).toBeVisible();
  await page.getByRole('button', { name: 'Tablet 768' }).click();
  expect(await page.locator('.preview iframe').evaluate((element) => element.contentWindow.innerWidth)).toBe(768);
  await page.getByRole('button', { name: 'Close preview' }).click();

  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Version 1 is live')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  expect(await headings(page)).toEqual(['Halves and quarters']);
});

test('blocks move by dragging and by keyboard, and undo puts them back', async ({ page }) => {
  const lesson = await publishedLesson(page, [textBlock('One'), textBlock('Two'), textBlock('Three')]);
  await page.goto(`/builder.html?id=${lesson.id}`);
  await expect.poll(() => headings(page)).toEqual(['One', 'Two', 'Three']);

  const handle = await page.locator('.drag-handle').first().boundingBox();
  const last = await page.locator('.block').last().boundingBox();
  await page.mouse.move(handle.x + 20, handle.y + 20);
  await page.mouse.down();
  await page.mouse.move(handle.x + 20, last.y + last.height - 20, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => headings(page)).toEqual(['Two', 'Three', 'One']);

  await page.keyboard.press('Control+z');
  await expect.poll(() => headings(page)).toEqual(['One', 'Two', 'Three']);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => headings(page)).toEqual(['Two', 'Three', 'One']);

  await page.locator('.block textarea[data-key="heading"]').first().focus();
  const down = page.locator('.block.selected').getByRole('button', { name: 'Move down' });
  await down.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['Three', 'Two', 'One']);
  await expect(down).toBeFocused();
});

test('a second tab cannot overwrite newer work', async ({ page, context }) => {
  const lesson = await publishedLesson(page, [textBlock('One')]);
  await page.goto(`/builder.html?id=${lesson.id}`);
  const other = await context.newPage();
  await other.goto(`/builder.html?id=${lesson.id}`);
  await page.getByLabel('Lesson title').fill('First tab');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/lessons/${lesson.id}`)).json()).lesson.title).toBe('First tab');
  await other.getByLabel('Lesson title').fill('Second tab');
  await expect(other.getByText('This lesson changed somewhere else')).toBeVisible();
});
