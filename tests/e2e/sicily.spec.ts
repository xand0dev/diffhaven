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
    // The new city may not have been drawn yet, and what has not been drawn does not count.
    const { frames } = await probe(page);
    await expect.poll(async () => (await probe(page)).frames, { timeout: 60_000 }).toBeGreaterThan(frames + 20);
    return (await probe(page)).geometries;
  };
  const once = await circle();
  // What the camera has not passed yet may still come, but no city stays behind.
  expect(await circle()).toBeLessThan(once + 3);
  expect(new URL(page.url()).hash).toBe(hash);
});

test('a link opens in Sicily, and a journey through its streets returns to the same line', async ({ page }) => {
  await page.goto('./?probe&theme=sicily#/demo/v1');
  // The night waits for nobody here.
  await expect(page.locator('#poster img')).toBeHidden();
  await page.getByRole('button', { name: /dispatch\.ts/ }).click();
  await expect(panel(page)).toBeVisible();
  await expect(look(page)).toHaveAttribute('data-look', 'sicily');
  // Without a graphics card this town gets about one frame a second, and a courier skips none of the way.
  await follow(page, 'src/transit/ferry.ts').click();
  await expect(line(page, 23)).toBeInViewport();
  await back(page).click();
  await expect(line(page, 4)).toBeInViewport();
});

test('the boat sails through the whole day, lanterns, evening lights and rain included', async ({ page }) => {
  await page.goto('./?probe&theme=sicily#/demo/v1?file=src%2Ftransit%2Fferry.ts&sail=1');
  await expect(page.getByRole('region', { name: 'Helm' }).getByRole('button', { name: 'Skip the way' })).toBeVisible();
  for (const [hour, next] of [['Noon', 'Golden hour'], ['Golden hour', 'Sun shower'], ['Sun shower', 'Noon']]) {
    await page.getByRole('button', { name: `Weather: ${hour}. Change to ${next}` }).click();
    const { frames } = await probe(page);
    await expect.poll(async () => (await probe(page)).frames, { timeout: 30_000 }).toBeGreaterThan(frames + 5);
  }
  // Water, shadows, reflection and the picture itself, with a course on the water.
  expect((await probe(page)).drawCalls).toBeLessThanOrEqual(220);
});

test('the legend of Sicily names what means something and what is scenery', async ({ page }) => {
  await page.goto('./?probe&theme=sicily#/demo/v1');
  await page.getByRole('button', { name: 'Legend' }).click();
  const legend = page.getByRole('region', { name: 'Legend' });
  await expect(legend).toContainText('House with a tiled roof');
  await expect(legend).toContainText('Carpet of petals');
  await expect(legend).toContainText('the volcano and its smoke');
});
