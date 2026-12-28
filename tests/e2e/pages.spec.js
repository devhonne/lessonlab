import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { begin, demoLesson } from './helpers.js';

test('the confusion map works with the keyboard', async ({ page }) => {
  const lesson = await demoLesson(page);
  await page.goto(`/insights.html?id=${lesson.id}`);
  await page.getByLabel('Showing').selectOption({ label: 'Version 1' });
  await expect(page.getByRole('article').getByRole('heading', { name: 'Lexical environments' })).toBeVisible();
  const slider = page.getByRole('slider');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('article').getByRole('heading', { name: 'Functions can remember' })).toBeVisible();
  const box = await slider.boundingBox();
  await page.mouse.move(box.x + 5, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 100, { steps: 6 });
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuenow', '4');
  await expect(page.getByRole('row', { name: /edited/ })).toContainText('lower');
});

const pages = {
  home: async (page) => { await page.goto('/'); await page.getByRole('slider').waitFor(); },
  login: async (page) => { await page.goto('/library.html'); await page.getByLabel('Email').waitFor(); },
  library: async (page) => { await demoLesson(page); await page.goto('/library.html'); await page.getByRole('heading', { name: 'Your lessons' }).waitFor(); },
  builder: async (page) => { const { id } = await demoLesson(page); await page.goto(`/builder.html?id=${id}`); await page.locator('.block').first().waitFor(); },
  lesson: async (page) => { await begin(page, await demoLesson(page)); for (let i = 0; i < 2; i += 1) await page.getByRole('button', { name: 'Next' }).click(); await page.getByRole('radio').first().waitFor(); },
  insights: async (page) => { const { id } = await demoLesson(page); await page.goto(`/insights.html?id=${id}`); await page.getByRole('slider').waitFor(); },
};

for (const [name, open] of Object.entries(pages)) {
  test(`${name} is accessible and fits a 320 px screen`, async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error' && !message.text().includes('401')) errors.push(message.text()); });
    await open(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`)).toEqual([]);
    await page.screenshot({ path: `test-results/shots/${name}-${info.project.name}.png`, fullPage: ['home', 'insights'].includes(name) });
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(errors).toEqual([]);
  });
}
