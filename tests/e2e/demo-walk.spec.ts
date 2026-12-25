import { back, expect, follow, line, openDemo, openDispatch, panel, probe, test, viewpoint } from './support.ts';

test.beforeEach(({ page }) => page.route('https://api.github.com/**', (route) => route.abort()));

test('accepts typing before the scene is ready', async ({ page }) => {
  await page.route('**/stage-*.js', () => undefined);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Walk through your code.' })).toBeVisible();
  const poster = page.locator('#poster img');
  await expect(poster).toHaveJSProperty('complete', true);
  expect(await poster.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(400);
  const field = page.getByRole('textbox');
  await field.fill('https://example.com/a/b');
  await page.getByRole('button', { name: 'Explore' }).click();
  await expect(page.getByRole('alert')).toContainText('github.com');
});

test('walks from the harbour along an import and back, without the API', async ({ page }) => {
  let requests = 0;
  page.on('request', (request) => (requests += request.url().includes('api.github.com') ? 1 : 0));
  await openDispatch(page);
  await expect(page.locator('.tag--invited')).toHaveCount(0);

  // The seam ends as the rule beside the line numbers.
  const rule = page.locator('.inspector__rule');
  await expect(rule).toBeVisible();
  await expect.poll(() => rule.evaluate((element) => element.getAnimations().length)).toBe(0);
  const [ruleBox, panelBox] = [await rule.boundingBox(), await panel(page).boundingBox()];
  expect(ruleBox?.height).toBeGreaterThan(400);
  expect((panelBox?.x ?? 0) / (page.viewportSize()?.width ?? 1)).toBeGreaterThan(0.3);

  const before = await viewpoint(page);
  await follow(page, 'src/transit/ferry.ts').click();
  await expect(page.locator('.journey__to')).toHaveText('src/transit/ferry.ts');
  await expect(panel(page)).toBeHidden();
  await expect(panel(page)).toBeVisible();
  await expect(line(page, 23)).toContainText('export function nextFerry');
  await expect(line(page, 23)).toHaveAttribute('data-selected', 'true');
  await expect(line(page, 23)).toBeInViewport();

  await page.getByRole('button', { name: 'See the route' }).click();
  await expect(page.getByText('dispatch.ts imports from')).toBeVisible();
  await back(page).click();
  await expect(line(page, 23)).toBeInViewport();

  await back(page).click();
  await expect(line(page, 4)).toHaveAttribute('data-selected', 'true');
  const after = await viewpoint(page);
  expect(after.pose).toEqual(before.pose);
  expect(after.scroll).toBe(before.scroll);
  expect(after.hash).toBe(`${before.hash}&line=4`);
  await expect(follow(page, 'src/transit/ferry.ts')).toBeFocused();
  expect(requests).toBe(0);
});

test('stays within its drawing budget and rests while hidden', async ({ page }) => {
  await openDemo(page);
  await page.waitForTimeout(2500);
  const before = await probe(page);
  expect(before.drawCalls).toBeGreaterThan(5);
  expect(before.drawCalls).toBeLessThanOrEqual(220);
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  const { frames } = await probe(page);
  await page.waitForTimeout(600);
  expect((await probe(page)).frames).toBe(frames);
  await hide(false);
  await expect.poll(async () => (await probe(page)).frames).toBeGreaterThan(frames);
});

test('labels the demo and offers no GitHub link for it', { tag: '@smoke' }, async ({ page }) => {
  await openDispatch(page);
  await expect(page.getByText('bundled sample')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open on GitHub' })).toHaveCount(0);
});
