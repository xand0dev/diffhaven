import { back, expect, follow, line, openDispatch, panel, test, viewpoint } from './support.ts';

test('drag takes the camera without a jump, Continue goes on, Escape returns', async ({ page }) => {
  await openDispatch(page);
  await follow(page, 'src/transit/ferry.ts').click();
  await page.waitForTimeout(1500);
  await page.mouse.move(500, 380);
  await page.mouse.down();
  await page.mouse.move(440, 370, { steps: 5 });
  await page.mouse.up();
  const go = page.getByRole('button', { name: 'Continue' });
  await expect(go).toBeVisible();
  await go.click();
  await expect(line(page, 23)).toBeInViewport();
  await back(page).click();
  await expect(line(page, 4)).toBeInViewport();

  await follow(page, 'src/transit/ferry.ts').click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/harbor/dispatch.ts');
  await follow(page, 'src/transit/ferry.ts').click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(line(page, 23)).toBeInViewport();
});

for (const [name, leave] of [
  ['the button', (page) => back(page).click()],
  ['Escape', (page) => page.keyboard.press('Escape')],
  ['the browser', (page) => page.goBack()],
] as [string, (page: import('@playwright/test').Page) => Promise<unknown>][]) {
  test(`${name} leads to the same previous place`, async ({ page }) => {
    await openDispatch(page);
    const source = page.getByRole('region', { name: 'Source' });
    await source.evaluate((element) => (element.scrollTop = 63));
    await page.waitForTimeout(400);
    const before = await viewpoint(page);
    await follow(page, 'src/harbor/berth.ts').click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(panel(page)).toHaveAttribute('aria-label', 'src/harbor/berth.ts');
    await leave(page);
    await expect(panel(page)).toHaveAttribute('aria-label', 'src/harbor/dispatch.ts');
    await expect(line(page, 5)).toHaveAttribute('data-selected', 'true');
    expect(await viewpoint(page)).toEqual({ ...before, hash: `${before.hash}&line=5` });
  });
}

test('a copied link opens the same line in a fresh browser, and after a reload', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openDispatch(page);
  await line(page, 22).click({ position: { x: 20, y: 8 } });
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#/demo/v1?file=src%2Fharbor%2Fdispatch.ts&line=22');
  expect(link).not.toContain('nextFerry');

  const other = await browser.newPage();
  await other.goto(link);
  await expect(line(other, 22)).toHaveAttribute('data-selected', 'true');
  await expect(line(other, 22)).toBeInViewport();
  await other.reload();
  await expect(line(other, 22)).toBeInViewport();
  await other.close();
});

test('ten quick selections end at the last one', async ({ page }) => {
  await openDispatch(page);
  const paths = await page.evaluate(() => ['board', 'fog', 'tide', 'berth', 'delay', 'time', 'capacity', 'timetable', 'dispatch', 'ferry']);
  for (const name of paths) {
    const field = page.getByRole('combobox', { name: 'Find a file' });
    await field.fill(name);
    await field.press('Enter');
  }
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/transit/ferry.ts');
  await expect(line(page, 23)).toContainText('nextFerry');
});
