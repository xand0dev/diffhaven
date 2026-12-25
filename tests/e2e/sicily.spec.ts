import type { Page } from '@playwright/test';
import { back, expect, follow, line, panel, probe, test } from './support.ts';

const look = (page: Page) => page.locator('html');
const rebuild = (page: Page, name: 'as a harbour' | 'in blocks' | 'in Sicily, by day') => page.getByRole('button', { name: `Rebuild the city ${name}` }).click();
const settled = (page: Page) => expect.poll(async () => (await probe(page)).changing, { timeout: 60_000 }).toBe(false);

test('three looks lead into each other, keep the place in the day and leave nothing behind', async ({ page }) => {
  // Three cities are built twice, one after the other.
  test.slow();
  await page.goto('./?probe#/demo/v1');
  await page.getByRole('button', { name: 'Weather: Night. Change to Sunrise' }).click();
  const { hash } = new URL(page.url());
  const circle = async () => {
    await rebuild(page, 'in Sicily, by day');
    await expect(look(page)).toHaveAttribute('data-look', 'sicily');
    await expect(page.getByRole('button', { name: 'Weather: Golden hour. Change to Sun shower' })).toBeVisible();
    await settled(page);
    await rebuild(page, 'in blocks');
    await expect(look(page)).toHaveAttribute('data-look', 'blocks');
    await settled(page);
    await rebuild(page, 'as a harbour');
    await expect(look(page)).toHaveAttribute('data-look', 'harbour');
    await expect(page.getByRole('button', { name: 'Weather: Sunrise. Change to Rain' })).toBeVisible();
    await settled(page);
    return (await probe(page)).geometries;
  };
  const once = await circle();
  // What the camera has not passed yet may still come, but no city stays behind.
  expect(await circle()).toBeLessThan(once + 3);
  expect(new URL(page.url()).hash).toBe(hash);
});

test('a link opens in Sicily, and a journey through its streets returns to the same line', async ({ page }) => {
  await page.goto('./?probe&theme=sicily#/demo/v1');
  await page.getByRole('button', { name: /dispatch\.ts/ }).click();
  await expect(panel(page)).toBeVisible();
  await expect(look(page)).toHaveAttribute('data-look', 'sicily');
  await follow(page, 'src/transit/ferry.ts').click();
  await expect(line(page, 23)).toBeInViewport({ timeout: 30_000 });
  await back(page).click();
  await expect(line(page, 4)).toBeInViewport({ timeout: 30_000 });
});

test('the legend of Sicily names what means something and what is scenery', async ({ page }) => {
  await page.goto('./?probe&theme=sicily#/demo/v1');
  await page.getByRole('button', { name: 'Legend' }).click();
  const legend = page.getByRole('region', { name: 'Legend' });
  await expect(legend).toContainText('House with a tiled roof');
  await expect(legend).toContainText('Carpet of petals');
  await expect(legend).toContainText('the volcano and its smoke');
});
