import { COMMIT, expect, line, serveRepository, test } from './support.ts';

test('shows hostile text as text', async ({ page }) => {
  const evil = '<img src=x onerror="window.hacked = 1"><script>window.hacked = 1</script>';
  await serveRepository(page, { files: { 'src/<b>evil</b>.ts': `const html = '${evil}';\n`, 'README.md': `${evil}\n` } });
  for (const [path, at] of [['src/<b>evil</b>.ts', 1], ['README.md', 1]] as const) {
    await page.goto('./');
    await page.goto(`./#/repo/some/project/${COMMIT}?file=${encodeURIComponent(path)}`);
    await expect(line(page, at)).toContainText(evil);
    await expect(page.locator('.source img, .source script, .inspector b, #labels b')).toHaveCount(0);
  }
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
});

test('the page may talk only to itself and GitHub', { tag: '@smoke' }, async ({ page, trouble }) => {
  await page.goto('./');
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(policy).toContain("connect-src 'self' https://api.github.com https://raw.githubusercontent.com;");
  expect(policy).not.toContain('unsafe');
  const blocked = await page.evaluate(() => fetch('https://example.com').then(() => false, () => true));
  expect(blocked).toBe(true);
  trouble.length = 0;
});

test('has a page in plain words that needs no script', { tag: '@smoke' }, async ({ browser, page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Guide' }).click();
  await expect(page).toHaveURL(/\/diffhaven\/guide\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How to see a GitHub repository as a 3D city');
  await expect(page.locator('script')).toHaveCount(0);
  for (const image of await page.locator('img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  await page.getByRole('link', { name: 'demo project' }).click();
  await expect(page.getByRole('combobox', { name: 'Find a file' })).toBeVisible();

  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(page.url().replace(/#.*/, ''));
  await expect(plain.getByRole('link', { name: 'guide' })).toBeVisible();
  await context.close();
});

test('tells search engines about both pages', { tag: '@smoke' }, async ({ page, request }) => {
  const map = await (await request.get('./sitemap.xml')).text();
  const listed = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, address]) => address);
  const own: (string | null)[] = [];
  for (const path of ['./', './guide/']) {
    await page.goto(path);
    own.push(await page.locator('link[rel=canonical]').getAttribute('href'));
  }
  expect(own).toEqual(listed);
  await page.goto('./');
  const facts = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '') as { url: string };
  expect(facts.url).toBe(listed[0]);
});

test('carries the licences of the work it is built from', { tag: '@smoke' }, async ({ request }) => {
  const text = await (await request.get('./licenses.txt')).text();
  for (const name of ['three', 'react', '@babel/parser', 'familjen-grotesk', 'commit-mono']) expect(text).toContain(name);
});
