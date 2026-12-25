import { describe, expect, it } from 'vitest';
import { landingLine, readDocument } from '../../src/code/document.ts';
import { createResolver } from '../../src/code/resolve.ts';
import { snapshotOf } from './support.ts';

const files = [
  'src/a.ts', 'src/b.ts', 'src/c.tsx', 'src/lib/index.ts', 'src/both.ts', 'src/both.js', 'src/types.d.ts',
  'src/data.json', 'src/a.b.ts', 'root.ts', 'src/вокзал.ts',
];
const resolve = createResolver(snapshotOf(files));
const read = (text: string, path = 'src/a.ts') => readDocument(path, text, () => resolve);

describe('resolution', () => {
  it.each([
    ['./b', 'src/b.ts'],
    ['./b.js', 'src/b.ts'],
    ['./b.ts', 'src/b.ts'],
    ['./c', 'src/c.tsx'],
    ['./lib', 'src/lib/index.ts'],
    ['./lib/', 'src/lib/index.ts'],
    ['./data.json', 'src/data.json'],
    ['./types', 'src/types.d.ts'],
    ['./a.b', 'src/a.b.ts'],
    ['../root', 'root.ts'],
    ['./вокзал', 'src/вокзал.ts'],
    ['./a', 'src/a.ts'],
  ])('%s leads to %s', (specifier, path) => expect(resolve('src/a.ts', specifier)).toEqual({ status: 'resolved', path }));

  it('offers every candidate of an ambiguous import', () =>
    expect(resolve('src/a.ts', './both')).toEqual({ status: 'ambiguous', candidates: ['src/both.ts', 'src/both.js'] }));

  it('explains why there is no way', () => {
    expect(resolve('src/a.ts', './nowhere')).toEqual({ status: 'unresolved', reason: 'not-found' });
    expect(resolve('src/a.ts', '../../secret')).toEqual({ status: 'unresolved', reason: 'outside-repository' });
    const partial = createResolver(snapshotOf(files, ['']));
    expect(partial('src/a.ts', './nowhere')).toEqual({ status: 'unresolved', reason: 'partial-tree' });
  });
});

describe('reading a file', () => {
  it('finds imports by syntax, not in comments or strings', async () => {
    const document = await read(
      [
        "// import { no } from './b';",
        "const text = \"import x from './b'\";",
        "/* export * from './b' */",
        'import {',
        '  one,',
        '  two as second,',
        "} from './b';",
        "export { default as three } from './c';",
        "export * from './lib';",
        "import * as all from './a.b';",
        "import react from 'react';",
        "const later = import('./b');",
      ].join('\n'),
    );
    expect(document.imports.map(({ specifier, names, kind, range }) => [specifier, names, kind, range.line, range.endLine])).toEqual([
      ['./b', ['one', 'two'], 'import', 7, 7],
      ['./c', ['default'], 'reexport', 8, 8],
      ['./lib', ['*'], 'reexport', 9, 9],
      ['./a.b', ['*'], 'import', 10, 10],
    ]);
    expect(document.outside.map((edge) => edge.specifier)).toEqual(['react']);
  });

  it('reads TSX and survives a cycle', async () => {
    const a = await read("import { B } from './c';\nexport const A = () => <B a={1}>text</B>;", 'src/c.tsx');
    expect(a.travel).toBe('supported');
    expect(a.imports[0]?.resolution).toEqual({ status: 'resolved', path: 'src/c.tsx' });
  });

  it('reads JavaScript with Flow annotations', async () => {
    const document = await read("import type { T } from './b';\nexport function use(x: T, y?: number): T { return (x: any); }", 'src/both.js');
    expect(document.travel).toBe('supported');
    expect(document.imports).toHaveLength(1);
    expect(document.exports.get('use')).toBe(2);
  });

  it('keeps the text whole', async () => {
    const text = "\ufeffconst a = `one\r\n${'two'}`;\r\n\r\n// <b>end</b>\n";
    for (const path of ['src/a.ts', 'a.py', 'a.md', 'a.unknown']) {
      const { lines } = await readDocument(path, text, () => resolve);
      expect(lines.map((line) => line.map((token) => token.text).join(''))).toEqual(['const a = `one', "${'two'}`;", '', '// <b>end</b>']);
    }
  });

  it('says when a language or a file cannot be travelled', async () => {
    expect((await read('import Foundation', 'src/App.swift')).travel).toBe('unsupported-language');
    expect((await read('import { from ', 'src/a.ts')).imports).toEqual([]);
  });
});

describe('landing', () => {
  it('finds the exported name', async () => {
    const document = await read(
      ['type T = 1;', 'export type { T };', '', 'export function nextFerry() {}', 'const x = 1;', 'export default x;', 'export const { p, q } = o;'].join('\n'),
    );
    expect(landingLine(document, ['nextFerry'])).toBe(4);
    expect(landingLine(document, ['missing'])).toBe(1);
    expect(landingLine(document, ['*'])).toBe(1);
    expect(landingLine(document, ['nextFerry', 'default'])).toBe(1);
  });
});
