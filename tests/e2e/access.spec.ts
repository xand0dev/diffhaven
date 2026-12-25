import type { Page } from '@playwright/test';
import { back, expect, follow, line, openDispatch, panel, probe, test } from './support.ts';

const walk = async (page: Page) => {
  await follow(page, 'src/transit/ferry.ts').click();
  await expect(line(page, 23)).toBeInViewport();
  await back(page).click();
  await expect(line(page, 4)).toHaveAttribute('data-selected', 'true');
};

test('works by keyboard alone, with focus always somewhere sensible', async ({ page }) => {
  await page.goto('./');
  const demo = page.getByRole('button', { name: 'Try the demo' });
  while (!(await demo.evaluate((element) => element === document.activeElement))) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Find a file' })).toBeVisible();
  await page.keyboard.press('/');
  await page.keyboard.type('dispatch.ts');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Source' })).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  await expect(follow(page, 'src/transit/ferry.ts')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Skip' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Source' })).toBeFocused();
  await expect(line(page, 23)).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(follow(page, 'src/transit/ferry.ts')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('#scene')).toBeFocused();
});

test('shows no empty picture while the window changes its size', async ({ page }) => {
  // A canvas is cleared when it gets a new size. Whoever looks must not see it before it is drawn again.
  await page.addInitScript(() => {
    const drawn = () => (window as unknown as { diffhaven?: { probe(): { frames: number } } }).diffhaven?.probe().frames ?? 0;
    const seen = Object.assign(window, { sizes: 0, empty: 0 });
    let cleared: number | null = null;
    const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width') as PropertyDescriptor & { set(value: number): void };
    Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
      ...width,
      set(this: HTMLCanvasElement, value: number) {
        if (this.id === 'scene') {
          cleared = drawn();
          seen.sizes++;
        }
        width.set.call(this, value);
      },
    });
    // A message sent while a frame is being prepared arrives when the frame has been shown.
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      if (cleared !== null && cleared > 0 && cleared === drawn()) seen.empty++;
      cleared = null;
    };
    const tick = () => {
      requestAnimationFrame(tick);
      port2.postMessage(null);
    };
    requestAnimationFrame(tick);
  });
  await page.goto('./?probe#/demo/v1');
  await expect.poll(async () => (await probe(page)).frames).toBeGreaterThan(3);
  const counts = () => page.evaluate(() => { const { sizes, empty } = window as unknown as { sizes: number; empty: number }; return { sizes, empty }; });
  const before = (await counts()).sizes;
  for (let i = 1; i <= 6; i++) {
    await page.setViewportSize({ width: 1000 - i * 30, height: 640 - i * 20 });
    await expect.poll(async () => (await counts()).sizes).toBeGreaterThanOrEqual(before + i);
  }
  expect((await counts()).empty).toBe(0);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('cuts to the target instead of flying', async ({ page }) => {
    await openDispatch(page);
    // A slow machine may take its time, but nobody may be seen on the way.
    await page.evaluate(() => {
      new MutationObserver(() => {
        if (document.querySelector('.journey')) document.body.dataset.travelled = 'yes';
      }).observe(document.body, { childList: true, subtree: true });
    });
    await follow(page, 'src/transit/ferry.ts').click();
    await expect(line(page, 23)).toBeInViewport();
    await expect(line(page, 23)).toHaveAttribute('data-selected', 'true');
    await back(page).click();
    await expect(line(page, 4)).toBeInViewport();
    await expect(page.locator('body')).not.toHaveAttribute('data-travelled');
  });
});

test.describe('without WebGL2', () => {
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : (original as (...all: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof original;
    }),
  );
  test('offers folders, reading, imports and Back as text', { tag: '@smoke' }, async ({ page, trouble }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await expect(page.getByText('cannot draw the city')).toBeVisible();
    await page.getByRole('button', { name: 'src/', exact: true }).click();
    await page.getByRole('button', { name: 'harbor/', exact: true }).click();
    await page.getByRole('button', { name: 'dispatch.ts' }).click();
    await walk(page);
    trouble.splice(0, trouble.length, ...trouble.filter((text) => !text.includes('WebGL')));
  });
});

test('keeps reading when the graphics context is lost', async ({ page }) => {
  await openDispatch(page);
  await page.evaluate(() => {
    const canvas = document.getElementById('scene') as HTMLCanvasElement;
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  await expect(page.locator('html')).toHaveAttribute('data-scene', 'absent');
  await expect(line(page, 4)).toBeVisible();
  await walk(page);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('reads and travels by touch, with the city in view', async ({ page }) => {
    await page.goto('./?probe');
    await page.getByRole('button', { name: 'Try the demo' }).tap();
    await page.getByRole('button', { name: /dispatch\.ts/ }).tap();
    await expect(panel(page)).toBeVisible();
    const box = await panel(page).boundingBox();
    expect(box?.y).toBeGreaterThan(844 * 0.3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    const pose = () => page.evaluate(() => JSON.stringify((window as unknown as { diffhaven: { probe(): { pose: object } } }).diffhaven.probe().pose));
    const before = await pose();
    await page.getByRole('region', { name: 'Source' }).evaluate((element) => element.scrollBy(0, 300));
    await page.waitForTimeout(300);
    expect(await pose()).toBe(before);
    await page.getByRole('region', { name: 'Source' }).evaluate((element) => element.scrollTo(0, 0));

    await follow(page, 'src/transit/ferry.ts').tap();
    await expect(line(page, 23)).toBeInViewport();
    await back(page).tap();
    await expect(line(page, 4)).toBeInViewport();
  });
});
