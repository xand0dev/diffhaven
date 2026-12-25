import type { Page } from '@playwright/test';
import { back, COMMIT, expect, line, openDemo, openDispatch, panel, serveRepository, test } from './support.ts';

const brief = (page: Page) => page.getByRole('complementary');
const go = (page: Page, name: string | RegExp) => brief(page).getByRole('button', { name }).click();

test('shows what a pull request forgot, and leads through it to the end', async ({ page }) => {
  await page.goto('./?probe');
  await page.getByRole('button', { name: 'Try a pull request' }).click();
  await expect(brief(page)).toContainText('Run fewer boats on holidays');
  await expect(brief(page)).toContainText('sailingsFrom is gone from timetable.ts');
  await expect(brief(page)).toContainText('The declaration of nextFerry changed in ferry.ts');
  await expect(page.locator('.tag--alarm').first()).toBeVisible();

  await go(page, /departures\.ts/);
  await expect(line(page, 3)).toHaveAttribute('data-selected', 'true');
  await expect(panel(page)).toContainText('Line 3 imports sailingsFrom');
  await back(page).click();

  await go(page, 'Start the review');
  for (const name of ['holiday.ts', 'timetable.ts', 'ferry.ts', 'winter-service.md', 'ferry.test.ts']) {
    await expect(panel(page)).toHaveAttribute('aria-label', new RegExp(`/${name.replace('.', '\\.')}$`));
    await expect(panel(page).getByRole('button', { name: 'Changes' })).toHaveAttribute('aria-pressed', 'true');
    const next = panel(page).getByRole('button', { name: /^Next: / });
    if (name === 'ferry.test.ts') await expect(next).toHaveCount(0);
    else await next.click();
  }
  await page.goBack();
  await expect(panel(page)).toHaveAttribute('aria-label', 'docs/winter-service.md');
});

test('shows the lines that went and the lines that came', async ({ page }) => {
  await page.goto('./#/demo/v1?pull=1&file=src%2Ftransit%2Fferry.ts');
  await expect(panel(page).getByText("import { sailingsFrom } from './timetable';")).toBeVisible();
  await expect(line(page, 7)).toContainText("import { departuresFrom } from './timetable';");
  await panel(page).getByRole('button', { name: 'Whole file' }).click();
  await expect(panel(page).getByText("import { sailingsFrom } from './timetable';")).toHaveCount(0);
  await expect(line(page, 1)).toBeVisible();
});

test('sails from one stop of the review to the next', async ({ page }) => {
  await page.goto('./#/demo/v1?pull=1');
  const helm = page.getByRole('region', { name: 'Helm' });
  await expect(brief(page)).toContainText('Look at these');
  await go(page, 'Sail the route');
  await expect(helm).toContainText('holiday.ts');
  await helm.getByRole('button', { name: 'Skip the way' }).click();
  await helm.getByRole('button', { name: 'Read holiday.ts' }).click();
  await panel(page).getByRole('button', { name: 'Next: timetable.ts' }).click();
  await expect(helm).toContainText('timetable.ts');
});

test('answers who uses a file, under an address of its own', async ({ page }) => {
  await openDispatch(page);
  await panel(page).getByRole('button', { name: 'Who uses it' }).click();
  await expect(brief(page)).toContainText('2 files import it');
  await expect(page).toHaveURL(/view=users/);
  await page.reload();
  await expect(brief(page)).toContainText('2 files import it');
  await go(page, /dispatch\.test\.ts/);
  await expect(panel(page)).toHaveAttribute('aria-label', 'tests/dispatch.test.ts');
  await back(page).click();
  await expect(brief(page)).toContainText('2 files import it');
  await back(page).click();
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/harbor/dispatch.ts');
});

test('offers a first walk with a reason for every stop', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Where to start' }).click();
  await expect(brief(page)).toContainText('what the project says about itself');
  await go(page, 'Start the walk');
  await expect(panel(page)).toHaveAttribute('aria-label', 'README.md');
  await panel(page).getByRole('button', { name: /^Next: / }).click();
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/harbor/dispatch.ts');
});

test('puts the map into words that can be pasted', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/demo/v1?pull=1');
  await expect(brief(page)).toContainText('Look at these');
  await go(page, 'Copy as Markdown');
  await expect(page.getByText('Copied as Markdown')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('`src/board/departures.ts:3` imports `sailingsFrom` from `src/transit/timetable.ts`');
  expect(text).toMatch(/\[Map of #1\]\(http[^)]+#\/demo\/v1\?pull=1\)/);
});

const project = {
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }\n',
  'src/tide.ts': 'export function tide(day: number) {\n  return day;\n}\n',
  'src/board.ts': "import { tide } from '@/tide';\n\ntide();\n",
  'src/quiet.ts': 'export const quiet = 1;\n',
};
const pull = { title: 'Ask for the day', files: [{ filename: 'src/tide.ts', status: 'modified', patch: '@@ -1,3 +1,3 @@\n-export function tide() {\n+export function tide(day: number) {\n   return day;\n }' }] };

test('maps a pull request from GitHub with three requests, and pins its commit', async ({ page }) => {
  const asked = await serveRepository(page, { files: project, pull });
  await page.goto('./#/some/project/pull/7');
  await expect(brief(page)).toContainText('Ask for the day');
  await expect(brief(page)).toContainText('The declaration of tide changed in tide.ts');
  await expect(brief(page).getByRole('button', { name: /board\.ts/ })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#/repo/some/project/${COMMIT}\\?pull=7$`));
  expect(asked).toEqual(['/pulls/7', '/pulls/7/files?per_page=100&page=1', `/git/trees/${COMMIT}?recursive=1`]);
});

test('says so when the imports cannot be read, and tries again', async ({ page }) => {
  await serveRepository(page, { files: project, pull });
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
  await page.goto('./#/some/project/pull/7');
  await expect(brief(page).getByRole('alert')).toContainText('could not be read');
  await expect(brief(page)).toContainText('Read in this order');
  await page.unroute('https://raw.githubusercontent.com/**');
  await serveRepository(page, { files: project, pull });
  await go(page, 'Try again');
  await expect(brief(page)).toContainText('The declaration of tide changed in tide.ts');
});

test('explains a pull request that is not there', async ({ page }) => {
  await serveRepository(page, { files: project });
  await page.goto('./#/some/project/pull/7');
  await expect(page.getByRole('alert')).toContainText('pull request');
});

test.describe('without WebGL2', () => {
  test('gives every answer as text', { tag: '@smoke' }, async ({ page, trouble }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto('./#/demo/v1?pull=1');
    await expect(brief(page)).toContainText('sailingsFrom is gone from timetable.ts');
    await expect(brief(page).getByRole('button', { name: 'Sail the route' })).toHaveCount(0);
    await go(page, 'Start the review');
    await panel(page).getByRole('button', { name: /^Used by/ }).click();
    await expect(brief(page)).toContainText('2 files import it');
    await back(page).click();
    await expect(panel(page)).toHaveAttribute('aria-label', 'src/transit/holiday.ts');
    trouble.length = 0;
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('keeps the city above the words, and a way back in reach', async ({ page }) => {
    await page.goto('./#/demo/v1?pull=1&file=src%2Ftransit%2Fferry.ts&view=users');
    await expect(brief(page)).toContainText('3 files import it');
    const box = await brief(page).boundingBox();
    expect(box?.y).toBeGreaterThan(844 * 0.45);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await back(page).tap();
    await expect(brief(page)).toContainText('Run fewer boats on holidays');
  });
});
