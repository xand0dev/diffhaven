import { describe, expect, it } from 'vitest';
import { searchPaths } from '../../src/app/search.ts';
import { snapshotOf, synthetic } from './support.ts';

describe('searchPaths', () => {
  const { files } = snapshotOf(['src/ferry.ts', 'src/ferry/index.ts', 'src/my-ferry.ts', 'docs/f-e-r-r-y.md', 'src/Порт.ts']);

  it('puts names before folders and folders before scattered letters', () => {
    expect(searchPaths(files, 'ferry')).toEqual(['src/ferry.ts', 'src/my-ferry.ts', 'src/ferry/index.ts', 'docs/f-e-r-r-y.md']);
    expect(searchPaths(files, 'FERRY.TS')[0]).toBe('src/ferry.ts');
    expect(searchPaths(files, 'порт')).toEqual(['src/Порт.ts']);
    expect(searchPaths(files, '  ')).toEqual([]);
    expect(searchPaths(files, 'zzz')).toEqual([]);
  });

  it('finds any of 10,000 paths, including those in shared buildings', () => {
    const paths = synthetic(10_000);
    const large = snapshotOf(paths).files;
    for (const path of [paths[0], paths[4321], paths[9999]]) {
      if (path) expect(searchPaths(large, path.slice(path.lastIndexOf('/') + 1))).toContain(path);
    }
  });
});
