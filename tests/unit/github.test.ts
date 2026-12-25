import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../../src/source/cache.ts';
import { decodeContent, PREVIEW_LIMIT, refuseEarly } from '../../src/source/content.ts';
import { createGithubSource } from '../../src/source/github.ts';
import { blob, COMMIT, REF, snapshotOf, TREE } from './support.ts';

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };

/** Answers from a table of paths and counts what was asked. */
function transport(replies: Record<string, Reply | (() => Promise<Reply>)>) {
  const asked: string[] = [];
  const fetcher = async (url: string, init: RequestInit): Promise<Response> => {
    const path = url.replace('https://api.github.com/repos/some/project', '');
    asked.push(path);
    expect(new Headers(init.headers).has('authorization')).toBe(false);
    expect(init.credentials).toBe('omit');
    const known = replies[path];
    const { status = 200, body = {}, headers = {} } = (typeof known === 'function' ? await known() : known) ?? { status: 404 };
    init.signal?.throwIfAborted();
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
  };
  return { asked, source: createGithubSource(new MemoryStore(), fetcher) };
}

const commit = {
  sha: COMMIT,
  commit: { message: 'fix: tide\n\nlong text', tree: { sha: TREE } },
  files: [{ filename: 'a.ts', status: 'modified' }, { filename: 'gone.ts', status: 'removed' }],
};
const whole = {
  '': { body: { name: 'Project', owner: { login: 'Some' }, default_branch: 'release/1 x' } },
  '/commits/release%2F1%20x': { body: commit },
  [`/commits/${COMMIT}`]: { body: commit },
  [`/git/trees/${TREE}?recursive=1`]: { body: { truncated: false, tree: [blob('a.ts'), { path: 'src', mode: '040000', type: 'tree', sha: 'e' }, blob('src/b.ts')] } },
} satisfies Record<string, Reply>;
const signal = () => new AbortController().signal;
const load = (source: ReturnType<typeof transport>['source'], commitSha: string | null = null) =>
  source.load({ ref: REF, commitSha }, signal(), () => undefined);

describe('loading a repository', () => {
  it('takes three requests, names its stages and pins the commit', async () => {
    // The answer renames the repository, so later addresses use the canonical spelling.
    const { asked, source } = transport(whole);
    const stages: string[] = [];
    const error = await source.load({ ref: REF, commitSha: null }, signal(), (stage) => stages.push(stage)).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: 'not-found' });
    expect(asked[1]).toBe('https://api.github.com/repos/Some/Project/commits/release%2F1%20x');

    const second = transport({ ...whole, '': { body: { name: 'project', owner: { login: 'some' }, default_branch: 'release/1 x' } } });
    stages.length = 0;
    const snapshot = await second.source.load({ ref: REF, commitSha: null }, signal(), (stage) => stages.push(stage));
    expect(second.asked).toHaveLength(3);
    expect(stages).toEqual(['repository', 'commit', 'tree']);
    expect(snapshot).toMatchObject({
      id: { kind: 'github', commitSha: COMMIT, treeSha: TREE },
      complete: true,
      lastCommit: { title: 'fix: tide', paths: ['a.ts'], partial: false },
    });
    expect(snapshot.files.map((file) => file.path)).toEqual(['a.ts', 'src/b.ts']);
  });

  it('takes two requests for a link and none the second time', async () => {
    const { asked, source } = transport(whole);
    await load(source, COMMIT);
    expect(asked).toHaveLength(2);
    await load(source, COMMIT);
    expect(asked).toHaveLength(2);
  });

  it.each<[string, Reply, string]>([
    ['404', { status: 404 }, 'not-found'],
    ['403 without a limit', { status: 403, headers: { 'x-ratelimit-remaining': '12' } }, 'refused'],
    ['403 at the limit', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '2000000000' } }, 'rate-limited'],
    ['429', { status: 429, headers: { 'retry-after': '30' } }, 'rate-limited'],
    ['500', { status: 500 }, 'network'],
    ['nonsense', { body: '<html>' }, 'malformed'],
    ['an incomplete answer', { body: { name: 'x' } }, 'malformed'],
  ])('tells %s apart and does not ask again', async (_, reply, kind) => {
    const { asked, source } = transport({ '': reply });
    await expect(load(source)).rejects.toMatchObject({ name: 'SourceError', kind });
    expect(asked).toHaveLength(1);
  });

  it('knows when the limit ends', async () => {
    const { source } = transport({ '': { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '2000000000' } } });
    await expect(load(source)).rejects.toMatchObject({ resetAt: 2_000_000_000_000 });
  });

  it('tells an empty repository from a vanished commit', async () => {
    const { source } = transport({ '': { body: { name: 'project', owner: { login: 'some' }, default_branch: 'main' } }, '/commits/main': { status: 409 } });
    await expect(load(source)).rejects.toMatchObject({ kind: 'empty' });
    for (const status of [404, 422]) {
      const gone = transport({ [`/commits/${COMMIT}`]: { status } });
      await expect(load(gone.source, COMMIT)).rejects.toMatchObject({ kind: 'snapshot-gone' });
    }
  });

  it('reports a broken connection', async () => {
    const source = createGithubSource(new MemoryStore(), () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(load(source)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('sharing and cancelling', () => {
  it('sends one request for two readers and cancels it only with the last', async () => {
    let answer: (reply: Reply) => void = () => undefined;
    const file = blob('a.ts');
    const { asked, source } = transport({ [`/git/blobs/${file.sha}`]: () => new Promise((resolve) => (answer = resolve)) });
    const snapshot = snapshotOf([file]);
    const record = snapshot.files[0] ?? expect.fail();
    const [first, second] = [new AbortController(), new AbortController()];
    const one = source.readFile(snapshot, record, first.signal);
    const two = source.readFile(snapshot, record, second.signal);
    await new Promise((resolve) => setTimeout(resolve));
    first.abort();
    await expect(one).rejects.toMatchObject({ name: 'AbortError' });
    answer({ body: { encoding: 'base64', content: btoa('const a = 1;') } });
    await expect(two).resolves.toEqual({ kind: 'text', text: 'const a = 1;' });
    expect(asked.filter((path) => path.startsWith('/git'))).toHaveLength(1);
  });

  it('keeps a bounded number of answers', async () => {
    const store = new MemoryStore(3);
    for (const url of ['a', 'b', 'c']) await store.set(url, url);
    await store.get('a');
    await store.set('d', 'd');
    expect(store.size).toBe(3);
    expect(await store.get('a')).toBe('a');
    expect(await store.get('b')).toBeUndefined();
  });
});

describe('a tree that GitHub has cut', () => {
  const root = [{ path: 'src', mode: '040000', type: 'tree', sha: 'e'.repeat(40) }, { path: 'docs', mode: '040000', type: 'tree', sha: 'f'.repeat(40) }];
  it('is marked and can be completed by folder', async () => {
    const { source } = transport({
      ...whole,
      [`/git/trees/${TREE}?recursive=1`]: { body: { truncated: true, tree: [blob('a.ts'), blob('src/b.ts')] } },
      [`/git/trees/${TREE}`]: { body: { truncated: false, tree: [blob('a.ts'), ...root] } },
      [`/git/trees/${'e'.repeat(40)}?recursive=1`]: { body: { truncated: false, tree: [blob('b.ts'), blob('deep/c.ts')] } },
      [`/git/trees/${'f'.repeat(40)}?recursive=1`]: { body: { truncated: false, tree: [blob('guide.md')] } },
    });
    const cut = await load(source, COMMIT);
    expect(cut).toMatchObject({ complete: false, pending: [''] });
    const listed = await source.loadFolder(cut, '', signal());
    expect(listed.pending).toEqual(['src', 'docs']);
    const src = await source.loadFolder(listed, 'src', signal());
    expect(src.pending).toEqual(['docs']);
    const all = await source.loadFolder(src, 'docs', signal());
    expect(all.complete).toBe(true);
    expect(all.files.map((file) => file.path)).toEqual(['a.ts', 'docs/guide.md', 'src/b.ts', 'src/deep/c.ts']);
  });
});

const RAW = `https://raw.githubusercontent.com/some/project/${COMMIT}`;

describe('the text of a file', () => {
  const file = blob('src/a b.ts');
  const snapshot = snapshotOf([file]);
  const record = snapshot.files[0] ?? expect.fail();

  it('comes from the host of raw files, once', async () => {
    const { asked, source } = transport({ [`${RAW}/src/a%20b.ts`]: { body: 'const a = 1;' } });
    for (let i = 0; i < 2; i++) await expect(source.readFile(snapshot, record, signal())).resolves.toEqual({ kind: 'text', text: 'const a = 1;' });
    expect(asked).toEqual([`${RAW}/src/a%20b.ts`]);
  });

  it('comes from the API when that host does not answer, but a skim stops there', async () => {
    const { asked, source } = transport({ [`${RAW}/src/a%20b.ts`]: { status: 503 }, [`/git/blobs/${file.sha}`]: { body: { encoding: 'base64', content: btoa('x') } } });
    await expect(source.readFile(snapshot, record, signal())).resolves.toEqual({ kind: 'text', text: 'x' });
    expect(asked).toHaveLength(2);
    await expect(source.skim(snapshot, record, signal())).rejects.toMatchObject({ kind: 'network' });
    expect(asked).toHaveLength(3);
  });
});

describe('a pull request', () => {
  const OLD = 'a'.repeat(40);
  const BASE = 'b'.repeat(40);
  const listed = (ref: string) => [
    { filename: 'src/new.ts', previous_filename: 'src/old.ts', status: 'renamed', additions: 1, deletions: 1, patch: '@@ -1 +1 @@ top\n-a\n+b', contents_url: `https://x/?ref=${ref}` },
    { filename: 'gone.ts', status: 'removed', additions: 0, deletions: 4, contents_url: `https://x/?ref=${ref}` },
    { filename: 'big.bin', status: 'modified', additions: 0, deletions: 0, contents_url: `https://x/?ref=${ref}` },
  ];
  const pull = { title: 'Move it', state: 'open', draft: false, merged_at: null, changed_files: 3, user: { login: 'someone' }, head: { sha: COMMIT }, base: { sha: BASE, repo: { name: 'project', owner: { login: 'some' } } } };
  const tree = { body: { truncated: false, tree: [blob('src/new.ts'), blob('big.bin')] } };
  const answers = { '/pulls/7': { body: pull }, '/pulls/7/files?per_page=100&page=1': { body: listed(COMMIT) }, [`/git/trees/${COMMIT}?recursive=1`]: tree };
  const open = (source: ReturnType<typeof transport>['source'], commitSha: string | null = null) => source.load({ ref: REF, commitSha, pull: 7 }, signal(), () => undefined);

  it('takes three requests and says what became of every file', async () => {
    const { asked, source } = transport(answers);
    const { change, id } = await open(source);
    expect(asked).toHaveLength(3);
    expect(id).toMatchObject({ commitSha: COMMIT });
    expect(change).toMatchObject({ number: 7, title: 'Move it', author: 'someone', state: 'open', total: 3, outdated: false });
    expect(change?.files.map(({ path, previousPath, status, hunks }) => [path, previousPath, status, hunks?.length ?? null])).toEqual([
      ['big.bin', null, 'modified', null], ['gone.ts', null, 'removed', null], ['src/new.ts', 'src/old.ts', 'renamed', 1],
    ]);
  });

  it('keeps a link to an older commit as it was, and says that there are newer ones', async () => {
    const { asked, source } = transport({ ...answers, [`/compare/${BASE}...${OLD}`]: { body: { files: listed(OLD).slice(1) } }, [`/git/trees/${OLD}?recursive=1`]: tree });
    expect((await open(source, OLD)).change).toMatchObject({ outdated: true, total: 2 });
    expect(asked).toEqual(['/pulls/7', `/compare/${BASE}...${OLD}`, `/git/trees/${OLD}?recursive=1`]);
  });

  it('does not mix two commits when somebody pushes in between', async () => {
    const { source } = transport({ ...answers, '/pulls/7/files?per_page=100&page=1': { body: listed(OLD) }, [`/compare/${BASE}...${COMMIT}`]: { body: { files: listed(COMMIT) } } });
    expect((await open(source)).change).toMatchObject({ outdated: false, total: 3 });
  });

  it('has its own word for a number that does not exist', async () => {
    await expect(open(transport({}).source)).rejects.toMatchObject({ kind: 'no-pull' });
  });
});

describe('contents', () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  it('shows UTF-8 and refuses the rest with a reason', () => {
    expect(decodeContent(bytes('порт 🚢'))).toEqual({ kind: 'text', text: 'порт 🚢' });
    expect(decodeContent(Uint8Array.of(65, 0, 66))).toEqual({ kind: 'refused', reason: 'binary' });
    expect(decodeContent(Uint8Array.of(0xff, 0xfe, 0x41))).toEqual({ kind: 'refused', reason: 'encoding' });
    expect(decodeContent(bytes('version https://git-lfs.github.com/spec/v1\noid sha256:1'))).toEqual({ kind: 'refused', reason: 'lfs' });
    expect(decodeContent(new Uint8Array(PREVIEW_LIMIT + 1))).toEqual({ kind: 'refused', reason: 'too-large' });
  });

  it('spends no request on what the tree already tells', () => {
    const reasons = snapshotOf([
      blob('big.ts', PREVIEW_LIMIT + 1),
      blob('exact.ts', PREVIEW_LIMIT),
      { path: 'link', mode: '120000', type: 'blob', sha: null },
      { path: 'module', mode: '160000', type: 'commit', sha: null },
      blob('photo.PNG'),
    ]).files.map((file) => [file.path, refuseEarly(file)]);
    expect(Object.fromEntries(reasons)).toEqual({
      'big.ts': 'too-large', 'exact.ts': null, link: 'symlink', module: 'submodule', 'photo.PNG': 'binary',
    });
  });
});
