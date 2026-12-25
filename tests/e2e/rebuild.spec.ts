import { back, expect, follow, line, openDemo, panel, probe, test } from './support.ts';

const helm = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Helm' });
const toBlocks = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Rebuild the city in blocks' });
const toHarbour = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Rebuild the city as a harbour' });
const settled = (page: import('@playwright/test').Page) => expect.poll(async () => (await probe(page)).changing, { timeout: 60_000 }).toBe(false);

test('rebuilds the city around the boat and back while it sails on', async ({ page }) => {
  await page.goto('./?probe#/demo/v1?sail=1');
  await expect(helm(page)).toBeVisible();
  const { hash } = new URL(page.url());
  const { pose: before, geometries } = await probe(page);

  await toBlocks(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'blocks');
  await page.keyboard.down('w');
  await expect.poll(async () => { const { pose } = await probe(page); return Math.hypot(pose.x - before.x, pose.z - before.z); }).toBeGreaterThan(2);
  await page.keyboard.up('w');
  await expect(helm(page)).toBeVisible();
  await settled(page);
  // The harbour is gone, not hidden.
  expect((await probe(page)).geometries).toBeLessThan(geometries);

  await toHarbour(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'harbour');
  await settled(page);
  expect(new URL(page.url()).hash).toBe(hash);
});

test('files open and lead back while the city is being rebuilt', async ({ page }) => {
  await openDemo(page);
  await toBlocks(page).click();
  await page.getByRole('button', { name: /dispatch\.ts/ }).click();
  await expect(panel(page)).toBeVisible();
  await follow(page, 'src/transit/ferry.ts').click();
  await expect(line(page, 23)).toBeInViewport({ timeout: 30_000 });
  await back(page).click();
  await expect(line(page, 4)).toBeInViewport({ timeout: 30_000 });
});

test('hurried presses end with the last look, and the legend speaks of it', async ({ page }) => {
  await openDemo(page);
  await toBlocks(page).click();
  await toHarbour(page).click();
  await toBlocks(page).click();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-look', 'blocks');
  await page.getByRole('button', { name: 'Legend' }).click();
  const legend = page.getByRole('region', { name: 'Legend' });
  await expect(legend).toContainText('Line of red cubes');
  await expect(legend).toContainText('Walking cubes, beaches, cranes and towers on squares, falling digits');
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the new look comes in one cut', async ({ page }) => {
    await openDemo(page);
    await toBlocks(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-look', 'blocks');
    // It is made ready out of sight for a moment. No front crosses the screen.
    await settled(page);
  });
});
