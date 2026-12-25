import { readFile } from 'node:fs/promises';
import { back, expect, openDemo, panel, test } from './support.ts';

const helm = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Helm' });
const where = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { diffhaven: { probe(): { pose: { x: number; z: number } } } }).diffhaven.probe().pose);

test('takes the boat, sails to a file, reads it and returns aboard', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Take the boat' }).click();
  await expect(helm(page)).toBeVisible();
  await expect(page).toHaveURL(/sail=1/);

  await helm(page).getByRole('button', { name: 'dispatch.ts' }).click();
  await expect(helm(page)).toContainText('Sailing to');
  await expect(page).toHaveURL(/file=src%2Fharbor%2Fdispatch\.ts&sail=1/);
  await helm(page).getByRole('button', { name: 'Skip the way' }).click();
  await helm(page).getByRole('button', { name: 'Read dispatch.ts' }).click();
  await expect(panel(page)).toBeVisible();
  await expect(page).not.toHaveURL(/sail=1/);

  await back(page).click();
  await expect(helm(page)).toContainText('dispatch.ts');
  await back(page).click();
  await expect(helm(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Take the boat' })).toBeVisible();
});

test('goes aboard straight from the first screen', async ({ page }) => {
  await page.goto('./?probe');
  await page.getByRole('button', { name: 'Take the boat' }).click();
  await expect(helm(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/demo\/v1\?sail=1/);
  await expect(page.getByRole('button', { name: 'Take the boat' })).toHaveCount(0);
});

test('steers by keys, gives the helm back, and leaves with Escape', async ({ page }) => {
  await page.goto('./?probe#/demo/v1?file=src%2Fsignals%2Flighthouse.ts&sail=1');
  await expect(helm(page)).toBeVisible();
  await expect(helm(page).getByRole('button', { name: 'Skip the way' })).toBeVisible();
  const before = await where(page);
  await page.keyboard.down('w');
  await expect(helm(page)).toContainText('You steer to');
  await expect.poll(async () => { const now = await where(page); return Math.hypot(now.x - before.x, now.z - before.z); }).toBeGreaterThan(3);
  await page.keyboard.up('w');
  await helm(page).getByRole('button', { name: 'Autopilot' }).click();
  await expect(helm(page)).toContainText('Sailing to');
  await page.keyboard.press('Escape');
  await expect(helm(page)).toBeHidden();
});

test('keeps the names of folders clear of the search and the buttons', async ({ page }) => {
  // From this pier, in a window of this shape, one name would lie on the buttons.
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto('./?probe#/demo/v1?file=src%2Fharbor%2Fdispatch.ts&sail=1');
  await helm(page).getByRole('button', { name: 'Skip the way' }).click();
  await expect(helm(page).getByRole('button', { name: 'Read dispatch.ts' })).toBeVisible();
  // The eye is still on its way to the pier, so the names are looked at for a while.
  const covered = await page.evaluate(async () => {
    const found = new Set<string | null>();
    const until = performance.now() + 3000;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      const head = [...document.querySelectorAll('.hud button, .hud input, .hud a')].map((element) => element.getBoundingClientRect());
      for (const name of document.querySelectorAll<HTMLElement>('#labels .tag--district')) {
        const box = name.getBoundingClientRect();
        const under = head.some((other) => other.left < box.right && box.left < other.right && other.top < box.bottom && box.top < other.bottom);
        if (name.style.visibility === 'visible' && under) found.add(name.textContent);
      }
    }
    return [...found];
  });
  expect(covered).toEqual([]);
});

test('changes the weather and switches the sound', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: /^Weather: Night/ }).click();
  await page.getByRole('button', { name: /^Weather: Sunrise/ }).click();
  await expect(page.getByRole('button', { name: /^Weather: Rain/ })).toBeVisible();
  const sound = page.getByRole('button', { name: /^Sound/ });
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('puts the boat at the pier without the way there', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('button', { name: 'Take the boat' }).click();
    await helm(page).getByRole('button', { name: 'dispatch.ts' }).click();
    await expect(helm(page).getByRole('button', { name: 'Read dispatch.ts' })).toBeVisible();
  });
});

test('saves a photo of the ride without the interface', async ({ page }) => {
  await page.goto('./?probe#/demo/v1?sail=1');
  await expect(helm(page)).toBeVisible();
  for (const take of [() => page.keyboard.press('p'), () => page.getByRole('button', { name: 'Save a photo' }).click()]) {
    const [photo] = await Promise.all([page.waitForEvent('download'), take()]);
    expect(photo.suggestedFilename()).toBe('diffhaven-demo-harbour-night.png');
    const file = await readFile(await photo.path());
    // Width and height stand in the first chunk of a PNG.
    const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
    const { width: w, height: h } = page.viewportSize() ?? { width: 1, height: 1 };
    expect(width).toBeGreaterThanOrEqual(w);
    expect(width / height).toBeCloseTo(w / h, 1);
    expect(file.length).toBeGreaterThan(50_000);
  }
});
