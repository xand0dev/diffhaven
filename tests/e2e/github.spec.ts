import type { Page } from '@playwright/test';
import { COMMIT, expect, follow, line, panel, probe, serveRepository, test } from './support.ts';

const files = {
  'src/index.ts': "import { tide } from './sea/tide';\nimport lodash from 'lodash';\nimport { gone } from './gone';\n\ntide();\n",
  'src/sea/tide.ts': '// The sea.\nexport function tide() {}\n',
  'src/порт/№1 #50%?.ts': 'export const x = 1;\n',
  'App.swift': 'import Foundation\nlet a = 1\n',
  'README.md': '# Project\n',
};

async function explore(page: Page, address = 'some/project'): Promise<void> {
  await page.goto('./');
  await page.getByRole('textbox').fill(address);
  await page.getByRole('button', { name: 'Explore' }).click();
}

async function find(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('combobox', { name: 'Find a file' })).toBeVisible();
  await page.keyboard.press('/');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
}

test('opens a repository with three requests, pins it and links to the same commit', { tag: '@smoke' }, async ({ page }) => {
  const asked = await serveRepository(page, { files });
  await explore(page, 'https://github.com/some/project.git');
  await expect(page.getByText(`commit ${COMMIT.slice(0, 7)}, 5 files`)).toBeVisible();
  expect(asked).toHaveLength(3);
  expect(page.url()).toContain(`#/repo/some/project/${COMMIT}`);

  await find(page, 'index.ts');
  await expect(line(page, 1)).toContainText("import { tide } from './sea/tide';");
  await expect(line(page, 3)).toContainText('not in this repository');
  await expect(page.getByText('Packages outside this city: lodash')).toBeVisible();
  await follow(page, 'src/sea/tide.ts').click();
  await expect(line(page, 2)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('link', { name: 'Open on GitHub' })).toHaveAttribute(
    'href',
    `https://github.com/some/project/blob/${COMMIT}/src/sea/tide.ts#L2`,
  );
  await page.goBack();
  await expect(line(page, 1)).toHaveAttribute('data-selected', 'true');
  // Reading files is free: the limit of the API is for finding projects.
  expect(asked).toHaveLength(3);
});

test('releases one city before it draws the next', async ({ page }) => {
  test.slow();
  await serveRepository(page, { files });
  await page.goto('./?probe#/demo/v1');
  const search = page.getByRole('combobox', { name: 'Find a file' });
  const settled = async (name: string) => {
    await expect(page.locator('.hud__project')).toHaveText(name);
    await expect(search).toBeVisible();
    // Shapes reach the graphics card when they are first seen, and a slow machine needs seconds to look around.
    const { frames } = await probe(page);
    await page.waitForTimeout(1500);
    await expect.poll(async () => (await probe(page)).frames).toBeGreaterThan(frames + 20);
    return (await probe(page)).geometries;
  };
  await settled('Demo port');
  const back = async () => {
    await page.goto(`./?probe#/repo/some/project/${COMMIT}`);
    await settled('some/project');
    await page.goto('./?probe#/demo/v1');
    return settled('Demo port');
  };
  // One count may still differ by a shape or two that the camera happened to pass. Whatever a city leaves behind adds up
  // instead: two returns are four cities.
  const once = await back();
  await back();
  expect(await back()).toBeLessThan(once + 3);
});

test('opens a path with any characters from its link', async ({ page }) => {
  await serveRepository(page, { files });
  await page.goto(`./#/repo/some/project/${COMMIT}?file=${encodeURIComponent('src/порт/№1 #50%?.ts')}&line=1`);
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/порт/№1 #50%?.ts');
  await expect(line(page, 1)).toContainText('export const x = 1;');
});

test('says that imports of other languages cannot be followed', async ({ page }) => {
  await serveRepository(page, { files });
  await page.goto(`./#/repo/some/project/${COMMIT}?file=App.swift`);
  await expect(page.getByText('not in this language yet')).toBeVisible();
  await expect(page.locator('.crossing')).toHaveCount(0);
});

test('explains missing repositories and used-up limits, and does not repeat requests', async ({ page }) => {
  let asked = 0;
  await page.route('https://api.github.com/**', (route) => {
    asked++;
    return route.fulfill({
      status: 403,
      json: {},
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'x-ratelimit-remaining, x-ratelimit-reset',
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800),
      },
    });
  });
  await explore(page);
  await expect(page.getByRole('alert')).toContainText('The limit resets at');
  await page.waitForTimeout(1500);
  expect(asked).toBe(1);
  await page.unroute('https://api.github.com/**');
  await serveRepository(page, { files });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(', 5 files').first()).toBeVisible();
  await explore(page, 'some/nowhere');
  await expect(page.getByRole('alert')).toContainText('no public repository');
});

test('offers the current version when a linked commit is gone', async ({ page }) => {
  await serveRepository(page, { files });
  await page.goto(`./#/repo/some/project/${'0'.repeat(40)}?file=README.md`);
  await expect(page.getByRole('alert')).toContainText('no longer on GitHub');
  await page.getByRole('button', { name: 'Open current version' }).click();
  await expect(panel(page)).toHaveAttribute('aria-label', 'README.md');
  expect(page.url()).toContain(COMMIT);
});

test('labels a shortened tree and loads folders on request', async ({ page }) => {
  await serveRepository(page, {
    files: { 'README.md': '# Large\n' },
    truncated: true,
    trees: { root: [{ path: 'far', type: 'tree', sha: 'b'.repeat(40) }], ['b'.repeat(40)]: [{ path: 'island.ts', type: 'blob', sha: 'c'.repeat(40) }] },
  });
  await explore(page);
  await page.getByText('Part of this city is missing').click();
  await page.getByRole('button', { name: 'Load' }).click();
  await expect(page.getByText('far', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Load' }).click();
  await expect(page.getByText('Part of this city is missing')).toHaveCount(0);
  await expect(page.getByText(', 2 files').first()).toBeVisible();
});

test('finds a file inside a shared building', async ({ page }) => {
  const many = Object.fromEntries(Array.from({ length: 2600 }, (_, i) => [`src/part${i % 12}/file-${i}.ts`, 'export {};\n']));
  await serveRepository(page, { files: many });
  await explore(page);
  await expect(page.getByText(', 2,600 files').first()).toBeVisible();
  await find(page, 'file-2599.ts');
  await expect(panel(page)).toHaveAttribute('aria-label', 'src/part7/file-2599.ts');
});
