import { describe, expect, it } from 'vitest';
import { githubFileUrl } from '../../src/domain/links.ts';
import { roleOf } from '../../src/domain/roles.ts';
import { blob, COMMIT, snapshotOf } from './support.ts';

describe('normalizeSnapshot', () => {
  it('sorts, removes duplicates and keeps modes', () => {
    const snapshot = snapshotOf([
      'b.ts',
      { path: 'link', mode: '120000', type: 'blob', sha: null },
      { path: 'vendor/lib', mode: '160000', type: 'commit', sha: null },
      { path: 'src', mode: '040000', type: 'tree', sha: 'x' },
      'a.ts',
      blob('b.ts', 5),
    ]);
    expect(snapshot.files.map((file) => [file.path, file.mode, file.sizeBytes])).toEqual([
      ['a.ts', 'regular', 900],
      ['b.ts', 'regular', 5],
      ['link', 'symlink', 0],
      ['vendor/lib', 'submodule', 0],
    ]);
    expect(snapshot.folders).toEqual([{ path: 'src', treeSha: 'x' }]);
    expect(snapshot.complete).toBe(true);
  });

  it('accepts an empty tree', () => expect(snapshotOf([])).toMatchObject({ files: [], suggestedPath: null }));

  it('invites to a likely entry and never invents one', () => {
    expect(snapshotOf(['README.md', 'src/deep/main.ts', 'src/index.ts', 'z.ts']).suggestedPath).toBe('src/index.ts');
    expect(snapshotOf(['README.md', 'App/View.swift']).suggestedPath).toBe('README.md');
  });
});

describe('roles and links', () => {
  it.each([
    ['src/a.ts', 'source'],
    ['src/a.test.ts', 'test'],
    ['VoidBarTests/BarTests.swift', 'test'],
    ['docs/guide.md', 'document'],
    ['LICENSE', 'document'],
    ['package.json', 'resource'],
  ])('%s is %s', (path, role) => expect(roleOf(path)).toBe(role));

  it('escapes every part of a path and pins the commit', () => {
    const snapshot = snapshotOf(['src/a b/#50%?.ts']);
    expect(githubFileUrl(snapshot, 'src/a b/#50%?.ts', 8)).toBe(
      `https://github.com/some/project/blob/${COMMIT}/src/a%20b/%2350%25%3F.ts#L8`,
    );
    expect(githubFileUrl(snapshot, 'README.md', 8)).toContain('README.md?plain=1#L8');
  });
});
