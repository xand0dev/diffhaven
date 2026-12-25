import { describe, expect, it } from 'vitest';
import { MOST_FILES, nearbyAliases, survey } from '../../src/app/atlas.ts';
import { plainReader } from '../../src/app/reader.ts';
import { directUsers } from '../../src/code/graph.ts';
import { SourceError } from '../../src/domain/errors.ts';
import type { SnapshotSource } from '../../src/domain/types.ts';
import { parsePatch } from '../../src/source/patch.ts';
import { MemoryStore } from '../../src/source/cache.ts';
import { blob, snapshotOf } from './support.ts';

function lake(files: Readonly<Record<string, string>>, answer: (path: string) => string = (path) => files[path] ?? '') {
  const asked: string[] = [];
  const source = { skim: async (_: unknown, { path }: { path: string }) => (asked.push(path), { kind: 'text', text: answer(path) }) } as unknown as SnapshotSource;
  return { asked, source, store: new MemoryStore(), reader: plainReader() };
}
const none = () => undefined;
const signal = () => new AbortController().signal;

describe('reading the imports of a whole project', () => {
  const files = { 'tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}', 'src/a.ts': "import '@/b';", 'src/b.ts': 'export {};', 'notes.md': '' };

  it('reads each file once, follows aliases and asks for nothing the second time', async () => {
    const tools = lake(files);
    const snapshot = snapshotOf(Object.keys(files));
    const steps: number[] = [];
    const { graph } = await survey(snapshot, tools, signal(), (read) => steps.push(read));
    expect(tools.asked).toEqual(['tsconfig.json', 'src/a.ts', 'src/b.ts']);
    expect(steps).toEqual([0, 1, 2]);
    expect(directUsers(graph, 'src/b.ts')).toEqual(['src/a.ts']);
    await survey(snapshot, tools, signal(), none);
    expect(tools.asked).toHaveLength(3);
  });

  it('counts what it could not read instead of guessing', async () => {
    const tools = lake(files, (path) => {
      if (path === 'src/b.ts') throw new SourceError('network', 'no');
      return path === 'src/a.ts' ? 'import { from' : '';
    });
    expect((await survey(snapshotOf(Object.keys(files)), tools, signal(), none)).graph).toMatchObject({ total: 2 });
    const many = snapshotOf(Array.from({ length: MOST_FILES + 5 }, (_, i) => blob(`src/${i}.ts`)));
    const { graph } = await survey(many, lake({}), signal(), none);
    expect(graph).toMatchObject({ read: MOST_FILES, total: MOST_FILES + 5 });
  });

  it('stops soon when GitHub asks for a pause, and at once when nobody waits', async () => {
    const tools = lake({}, () => {
      throw new SourceError('rate-limited', 'pause');
    });
    const many = snapshotOf(Array.from({ length: 500 }, (_, i) => `src/${i}.ts`));
    expect((await survey(many, tools, signal(), none)).graph.read).toBe(0);
    expect(tools.asked.length).toBeLessThan(40);
    const abort = new AbortController();
    abort.abort();
    await expect(survey(many, tools, abort.signal, none)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('needs only the settings above one file to follow its imports', async () => {
    const tools = lake({ ...files, 'other/package.json': '{}' });
    const aliases = await nearbyAliases(snapshotOf([...Object.keys(files), 'other/package.json']), 'src/a.ts', tools.source, signal());
    expect(tools.asked).toEqual(['tsconfig.json']);
    expect(aliases('src/a.ts', '@/b').places).toEqual(['src/b']);
  });
});

describe('a patch', () => {
  it('knows the number of every line on both sides', () => {
    const [first, second] = parsePatch('@@ -1,3 +1,3 @@ class A\n a\n-b\n+c\n\\ No newline at end of file\n@@ -10 +10,2 @@\n d\n+e');
    expect(first?.heading).toBe('class A');
    expect(first?.lines).toEqual([
      { kind: 'context', text: 'a', line: 1, oldLine: 1 },
      { kind: 'removed', text: 'b', line: null, oldLine: 2 },
      { kind: 'added', text: 'c', line: 2, oldLine: null },
    ]);
    expect(second?.lines.map(({ line }) => line)).toEqual([10, 11]);
    expect(parsePatch('nonsense')).toEqual([]);
    expect(parsePatch('@@ -1,3 +1,4 @@\n a\n\n+b\n c\n')[0]?.lines.map(({ line }) => line)).toEqual([1, 2, 3, 4]);
  });
});
