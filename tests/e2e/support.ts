import { test as base, expect, type Page } from '@playwright/test';

export { expect };

/** Every test fails on a page error, a console error, a drawing that the graphics card refused or a request to an unexpected host. */
export const test = base.extend<{ trouble: string[] }>({
  trouble: [
    async ({ page }, use) => {
      const trouble: string[] = [];
      page.on('pageerror', (error) => trouble.push(error.message));
      page.on('console', (message) => {
        const [type, text] = [message.type(), message.text()];
        // The browser itself reports every answer that is not 200; tests that provoke one check the page instead.
        if (type === 'error' && !text.startsWith('Failed to load resource')) trouble.push(text);
        // A shader with a mistake in it is no error for the browser. The thing is just not there.
        if (type === 'warning' && text.includes('INVALID_')) trouble.push(text);
      });
      page.on('request', (request) => {
        const { hostname, protocol } = new URL(request.url());
        if (protocol.startsWith('http') && !['localhost', 'api.github.com', 'raw.githubusercontent.com'].includes(hostname)) trouble.push(request.url());
      });
      await use(trouble);
      expect(trouble).toEqual([]);
    },
    { auto: true },
  ],
});

export const panel = (page: Page) => page.getByRole('article');
export const line = (page: Page, number: number) => page.locator(`[data-line="${number}"]`);
export const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true });
export const follow = (page: Page, path: string) => page.getByRole('button', { name: `Follow import to ${path}`, exact: true }).first();

export async function openDemo(page: Page): Promise<void> {
  await page.goto('./?probe');
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await expect(page.getByRole('combobox', { name: 'Find a file' })).toBeVisible();
}

export async function openDispatch(page: Page): Promise<void> {
  await openDemo(page);
  await page.getByRole('button', { name: /dispatch\.ts/ }).click();
  await expect(panel(page)).toBeVisible();
  await expect(line(page, 4)).toContainText("import { nextFerry } from '../transit/ferry';");
}

interface Probe {
  readonly drawCalls: number;
  readonly geometries: number;
  readonly frames: number;
  readonly changing: boolean;
  readonly pose: { readonly x: number; readonly z: number };
}

/** The page reports on itself as soon as it has a picture. */
export async function probe(page: Page): Promise<Probe> {
  await page.waitForFunction(() => 'diffhaven' in window);
  return page.evaluate(() => (window as unknown as { diffhaven: { probe(): Probe } }).diffhaven.probe());
}

/** What has to be the same after going away and coming back. */
export const viewpoint = (page: Page) =>
  page.evaluate(() => {
    const { probe } = (window as unknown as { diffhaven: { probe(): { pose: Record<string, number> } } }).diffhaven;
    const { pose } = probe();
    return {
      hash: window.location.hash,
      scroll: document.querySelector('.source')?.scrollTop,
      pose: Object.values(pose).map((value) => Math.round(value * 100) / 100),
    };
  });

export const COMMIT = 'a1b2c3d4'.repeat(5);
const TREE = 'f0'.repeat(20);

export interface FakePull {
  readonly title: string;
  readonly files: readonly { filename: string; status: string; patch?: string; additions?: number; deletions?: number }[];
}

export interface FakeRepository {
  /** Pull request 7, whose head is the commit of this repository. */
  readonly pull?: FakePull;
  readonly files: Readonly<Record<string, string>>;
  readonly truncated?: boolean;
  /** Listings of single trees, by SHA. */
  readonly trees?: Readonly<Record<string, readonly { path: string; type: string; sha: string }[]>>;
}

/** Serves a repository in place of GitHub. Returns the requests to its API, which are limited. Files are another matter. */
export async function serveRepository(page: Page, { files, truncated = false, trees = {}, pull }: FakeRepository): Promise<string[]> {
  const asked: string[] = [];
  const paths = Object.keys(files);
  const sha = (path: string) => paths.indexOf(path).toString(16).padStart(40, '0');
  const entry = (path: string) => ({ path, mode: '100644', type: 'blob', sha: sha(path), size: Buffer.byteLength(files[path] ?? '') });
  await page.route('https://api.github.com/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/repos/some/project', '') + new URL(route.request().url()).search;
    asked.push(path);
    const json = (body: unknown) => route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
    if (path === '') return json({ name: 'project', owner: { login: 'some' }, default_branch: 'main' });
    if (path === '/commits/main' || path === `/commits/${COMMIT}`) {
      return json({ sha: COMMIT, commit: { message: 'Add the tide table', tree: { sha: TREE } }, files: paths.slice(0, 1).map((filename) => ({ filename, status: 'modified' })) });
    }
    if (pull && path === '/pulls/7') {
      const base = { sha: 'b'.repeat(40), repo: { name: 'project', owner: { login: 'some' } } };
      return json({ title: pull.title, state: 'open', draft: false, merged_at: null, changed_files: pull.files.length, user: { login: 'someone' }, head: { sha: COMMIT }, base });
    }
    if (pull && path === '/pulls/7/files?per_page=100&page=1') return json(pull.files.map((file) => ({ additions: 1, deletions: 1, contents_url: `?ref=${COMMIT}`, ...file })));
    if (path === `/git/trees/${TREE}?recursive=1` || path === `/git/trees/${COMMIT}?recursive=1`) return json({ truncated, tree: paths.map(entry) });
    const [, tree] = /^\/git\/trees\/(\w+)/.exec(path) ?? [];
    if (tree === TREE || (tree && trees[tree])) {
      return json({ truncated: false, tree: (trees[tree === TREE ? 'root' : tree] ?? []).map((item) => ({ mode: item.type === 'tree' ? '040000' : '100644', size: 10, ...item })) });
    }
    const blob = paths.find((name) => path === `/git/blobs/${sha(name)}`);
    if (blob !== undefined) return json({ encoding: 'base64', content: Buffer.from(files[blob] ?? '').toString('base64') });
    return route.fulfill({ status: 404, json: { message: 'Not Found' }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(`/some/project/${COMMIT}/`, '');
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'text/plain; charset=utf-8' };
    return route.fulfill(path in files ? { body: files[path] ?? '', headers } : { status: 404, body: '404: Not Found', headers });
  });
  return asked;
}
