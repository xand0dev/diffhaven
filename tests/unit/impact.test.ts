import { describe, expect, it } from 'vitest';
import { patchOf } from '../../build/difference.ts';
import { readDemoChange, readDemoPort } from '../../build/demo-snapshot.ts';
import { factsOf } from '../../src/code/facts.ts';
import { buildGraph } from '../../src/code/graph.ts';
import { guide } from '../../src/code/guide.ts';
import { reasonsOf, review } from '../../src/code/impact.ts';
import { createResolver } from '../../src/code/resolve.ts';
import type { FileFacts, ImportGraph } from '../../src/domain/graph.ts';
import type { Change, ChangedFile, Snapshot } from '../../src/domain/types.ts';
import { parsePatch } from '../../src/source/patch.ts';
import { blob, snapshotOf } from './support.ts';

type Files = Readonly<Record<string, string>>;

function graphOf(snapshot: Pick<Snapshot, 'files' | 'complete'>, contents: Files, change: Change | null): ImportGraph {
  const facts = new Map<string, FileFacts>();
  for (const [path, text] of Object.entries(contents)) {
    const own = /\.[jt]sx?$/.test(path) ? factsOf(path, text) : null;
    if (own) facts.set(path, own);
  }
  const old = (change?.files ?? []).flatMap((file) => (file.status === 'removed' ? [file.path] : (file.previousPath ?? [])));
  return buildGraph({ facts, total: facts.size, resolve: createResolver(snapshot), resolveGone: createResolver({ files: snapshotOf(old).files, complete: true }) });
}

/** Compares two small projects as a pull request. */
function compare(before: Files, after: Files) {
  const files = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap((path): ChangedFile[] => {
    const [old, now] = [before[path], after[path]];
    if (old === now) return [];
    const status = old === undefined ? 'added' : now === undefined ? 'removed' : 'modified';
    return [{ path, previousPath: null, status, additions: 1, deletions: 1, hunks: parsePatch(patchOf(old ?? '', now ?? '')) }];
  });
  const change: Change = { number: 7, title: '', author: null, state: 'open', files, total: files.length, outdated: false };
  return review(change, graphOf(snapshotOf(Object.keys(after).map((path) => blob(path))), after, change));
}
const brief = (result: ReturnType<typeof compare>) => result.findings.map(({ path, line, level, names, via }) => `${path}:${line} ${level} ${names.join()}${via ? ` via ${via}` : ''}`);

describe('what a change may have forgotten', () => {
  const lib = 'export function area(r: number) {\n  return square(r) * 3;\n}\nfunction square(n: number) {\n  return n * n;\n}\nexport const unit = 1;\n';
  const user = (names: string, from = './lib') => `import { ${names} } from '${from}';\n`;

  it('finds a file that asks for a name that is gone', () => {
    const files = { 'user.ts': `\n${user('area')}`, 'other.ts': user('unit') };
    expect(brief(compare({ ...files, 'lib.ts': lib }, { ...files, 'lib.ts': lib.replace('area(r', 'surface(r') }))).toEqual(['user.ts:2 broken area']);
  });

  it('follows an edit inside the file to the names that stand on it', () => {
    const files = { 'user.ts': user('area'), 'other.ts': user('unit') };
    expect(brief(compare({ ...files, 'lib.ts': lib }, { ...files, 'lib.ts': lib.replace('n * n', 'n ** 2') }))).toEqual(['user.ts:1 inside area']);
  });

  it('tells a new way of use from a new way of work', () => {
    const one = `${user('a')}use({ b: 1, c: 1 });\n`;
    const levels = (before: string, after: string) => brief(compare({ 'user.ts': one, 'lib.ts': before }, { 'user.ts': one, 'lib.ts': after }));
    const many = (head: string, body = '  return 1;') => `export function a(\n  ${head}\n) {\n${body}\n}\n`;
    expect(levels(many('x: number'), many('x: string'))).toEqual(['user.ts:1 shape a']);
    expect(levels(many('x: number'), many('x: number', '  log();\n  return 1;'))).toEqual(['user.ts:1 inside a']);
    expect(levels(many('x: number', '  return 1;\n  log();'), many('x: number'))).toEqual(['user.ts:1 inside a']);
    expect(levels('export const a = 1;\n', 'export const a = 2;\n')).toEqual(['user.ts:1 inside a']);
    expect(levels('export const a = (x: 1) =>\n  x;\n', 'export const a = (x: 1) =>\n  -x;\n')).toEqual(['user.ts:1 inside a']);
    expect(levels('export const a = (x: 1) =>\n  x;\n', 'export const a = (x: 2) =>\n  x;\n')).toEqual(['user.ts:1 shape a']);
    expect(levels('export interface a {\n  b: 1;\n}\n', 'export interface a {\n  b: 2;\n}\n')).toEqual(['user.ts:1 shape a']);
    const type = (hidden: string, open: string) => `export class a {\n  private n = ${hidden};\n  b(x: ${open}) {\n    return x;\n  }\n}\n`;
    expect(levels(type('1', '1'), type('2', '1'))).toEqual(['user.ts:1 inside a']);
    expect(levels(type('1', '1'), type('1', '2'))).toEqual(['user.ts:1 shape a']);
    expect(levels(type('1', '1'), type('1', '1').replace('  b(', '  c(y: 1) {\n    return y;\n  }\n  b('))).toEqual(['user.ts:1 inside a']);
    const open = (more: string) => `export interface a {\n  b: 1;\n${more}}\n`;
    expect(levels(open(''), open('  c?: 1;\n'))).toEqual(['user.ts:1 inside a']);
    expect(levels(open(''), open('  c: 1;\n'))).toEqual(['user.ts:1 shape a']);
    expect(levels(open('  c: 1;\n'), open('  c?: 1;\n'))).toEqual(['user.ts:1 shape a']);
    expect(levels(open('  c?: 1;\n'), open(''))).toEqual(['user.ts:1 shape a']);
  });

  it('asks only those who know the member that changed', () => {
    const users = {
      'near.ts': "import { Boat } from './lib';\nexport const go = (boat: Boat) => boat.sail(1);\n",
      'far.ts': "import { Boat } from './lib';\nexport const name = (boat: Boat) => boat.name;\n",
      'yard.ts': "import type { Boat } from './lib';\nexport const boat: Boat = { name: 'a', sail: () => 1 };\n",
    };
    const levels = (before: string, after: string) => brief(compare({ ...users, 'lib.ts': before }, { ...users, 'lib.ts': after }));
    const type = (...members: string[]) => `export interface Boat {\n${members.map((member) => `  ${member};\n`).join('')}}\n`;
    const [name, sail] = ['name: string', 'sail(to: number): void'];
    expect(levels(type(name, sail), type(name, 'sail(to: string): void'))).toEqual(['near.ts:1 shape Boat', 'yard.ts:1 shape Boat', 'far.ts:1 inside Boat']);
    expect(levels(type(name, sail), type(name))).toEqual(['near.ts:1 shape Boat', 'yard.ts:1 shape Boat', 'far.ts:1 inside Boat']);
    const { findings } = compare({ ...users, 'lib.ts': type(name, sail) }, { ...users, 'lib.ts': type(name) });
    expect(reasonsOf(findings.filter(({ level }) => level === 'shape'))).toEqual(['Boat.sail']);
    // Only the yard builds boats, so only the yard misses what a boat now needs.
    expect(levels(type(name, sail), type(name, sail, 'flag: string'))).toEqual(['yard.ts:1 shape Boat', 'far.ts:1 inside Boat', 'near.ts:1 inside Boat']);
    expect(levels(type(name, sail), type(name, sail).replace('Boat', 'Boat<T>'))).toHaveLength(3);
    expect(levels('export class Boat {\n  static old() {}\n  sail(\n    to: 1,\n  ) {}\n}\n', 'export class Boat {\n  static old() {}\n  sail(\n    to: 2,\n  ) {}\n}\n')).toEqual([
      'near.ts:1 shape Boat', 'yard.ts:1 shape Boat', 'far.ts:1 inside Boat',
    ]);
  });

  it('says nothing about comments, blank lines and files that are in the change', () => {
    const files = { 'user.ts': user('area') };
    expect(brief(compare({ ...files, 'lib.ts': lib }, { ...files, 'lib.ts': lib.replace('  return s', '\n  // round\n  return s') }))).toEqual([]);
    const both = compare({ 'user.ts': user('unit'), 'lib.ts': lib }, { 'user.ts': user('area'), 'lib.ts': lib.replace('n * n', 'n ** 2') });
    expect(brief(both)).toEqual([]);
  });

  it('looks through files that only pass a name on, under its new name', () => {
    const files = { 'index.ts': "export { area as size } from './lib';\nexport * from './lib';\n", 'a.ts': user('size', '.'), 'b.ts': user('unit', '.'), 'c.ts': user('area', '.') };
    expect(brief(compare({ ...files, 'lib.ts': lib }, { ...files, 'lib.ts': lib.replace('* 3', '* 3.14') }))).toEqual(['a.ts:1 inside size via index.ts', 'c.ts:1 inside area via index.ts']);
    expect(brief(compare({ ...files, 'lib.ts': lib }, { ...files, 'lib.ts': lib.replaceAll('area', 'surface') }))).toEqual([
      'c.ts:1 broken area via index.ts',
      'index.ts:1 broken area',
      'a.ts:1 broken size via index.ts',
    ].sort());
  });

  it('finds imports of a file that was taken away, and knows CommonJS only as a whole', () => {
    const files = { 'user.ts': user('area') };
    expect(brief(compare({ ...files, 'lib.ts': lib }, files))).toEqual(['user.ts:1 broken area']);
    const old = { 'main.js': "const lib = require('./old');\n" };
    expect(brief(compare({ ...old, 'old.js': 'module.exports = { a: 1 };\n' }, { ...old, 'old.js': 'module.exports = { a: 2 };\n' }))).toEqual(['main.js:1 inside *']);
  });

  it('orders the route by what the rest stands on, tests last and lock files after them', () => {
    const before = { 'lib.ts': lib, 'app.ts': user('area'), 'app.test.ts': "import './app';\n", 'package-lock.json': '{}\n', 'README.md': 'a\n' };
    const after = Object.fromEntries(Object.entries(before).map(([path, text]) => [path, `${text}${path.endsWith('json') || path.endsWith('md') ? ' \n' : 'export const more = 1;\n'}`]));
    const { stops } = compare(before, after);
    expect(stops.map(({ path }) => path)).toEqual(['lib.ts', 'app.ts', 'README.md', 'app.test.ts', 'package-lock.json']);
    expect(stops[0]).toMatchObject({ users: 1, reach: 2, tests: 1 });
  });
});

describe('the bundled pull request', () => {
  it('forgets the hall board and the dispatcher', async () => {
    const { snapshot, contents } = await readDemoChange();
    if (!snapshot.change) throw new Error('No change');
    const result = review(snapshot.change, graphOf(snapshot, contents, snapshot.change));
    expect(brief(result)).toEqual([
      'src/transit/index.ts:6 broken sailingsFrom',
      'src/board/departures.ts:3 broken sailingsFrom via src/transit/index.ts',
      'tests/timetable.test.ts:2 broken sailingsFrom',
      'src/harbor/dispatch.ts:4 shape nextFerry',
    ].sort((a, b) => Number(a.includes('shape')) - Number(b.includes('shape')) || Number(a.startsWith('tests')) - Number(b.startsWith('tests')) || (a < b ? -1 : 1)));
    expect(result.stops.map(({ path }) => path)).toEqual([
      'src/transit/holiday.ts', 'src/transit/timetable.ts', 'src/transit/ferry.ts', 'docs/winter-service.md', 'tests/ferry.test.ts',
    ]);
    expect(snapshot.change.files.find((file) => file.status === 'removed')?.path).toBe('src/board/flap.ts');
  });

  it('gives the port a walk with reasons', async () => {
    const { snapshot, contents } = await readDemoPort();
    const stops = guide(snapshot, graphOf(snapshot, contents, null));
    expect(stops.map(({ path, why }) => `${why} ${path}`)).toMatchInlineSnapshot(`
      [
        "readme README.md",
        "entry src/harbor/dispatch.ts",
        "hub src/shared/time.ts",
        "hub src/transit/timetable.ts",
        "hub src/transit/vessels.ts",
        "conductor src/main.ts",
        "test tests/dispatch.test.ts",
      ]
    `);
  });
});
