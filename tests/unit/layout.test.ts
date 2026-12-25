import { describe, expect, it } from 'vitest';
import type { CityLayout } from '../../src/domain/types.ts';
import { BUDGET, planCity } from '../../src/layout/index.ts';
import { shortestPath } from '../../src/layout/route.ts';
import { snapshotOf, synthetic } from './support.ts';

const cases: Record<string, readonly string[]> = {
  'one file': ['README.md'],
  'a flat project': Array.from({ length: 30 }, (_, i) => `file${i}.ts`),
  'a dominant folder': [...Array.from({ length: 60 }, (_, i) => `src/${['a', 'b', 'c'][i % 3]}/f${i}.ts`), 'package.json'],
  'many packages': Array.from({ length: 200 }, (_, i) => `packages/p${i % 40}/src/f${i}.ts`),
  'deep nesting': Array.from({ length: 20 }, (_, i) => `${'a/'.repeat(i + 1)}f.ts`),
  'other alphabets': ['док/план.md', '日本/港.ts', 'emoji/🚢.ts', 'a b/c d.ts'],
  'a large project': synthetic(3000),
};

describe.each(Object.entries(cases))('plan of %s', (_, paths) => {
  const layout = planCity(snapshotOf(paths));

  it('is the same for any order of files', () => {
    const shuffled = [...paths].sort((a, b) => a.length - b.length || (a < b ? 1 : -1));
    expect(planCity(snapshotOf(shuffled)).hash).toBe(layout.hash);
  });

  it('houses every path exactly once', () => {
    expect([...layout.parcelByPath.keys()].sort()).toEqual([...paths].sort());
    expect(layout.parcels.flatMap((parcel) => parcel.paths)).toHaveLength(paths.length);
    expect(layout.parcels.length).toBeLessThanOrEqual(BUDGET.desktop);
    layout.parcels.forEach((parcel, index) => expect(parcel.index).toBe(index));
  });

  it('keeps buildings apart and on their islands', () => {
    expect(overlaps(layout)).toEqual([]);
    for (const parcel of layout.parcels) {
      const { rect } = layout.islands[parcel.island] ?? expect.fail('no island');
      expect(parcel.x - parcel.width / 2).toBeGreaterThan(rect.minX);
      expect(parcel.x + parcel.width / 2).toBeLessThan(rect.maxX);
      expect(parcel.z - parcel.depth / 2).toBeGreaterThan(rect.minZ);
      expect(parcel.z + parcel.depth / 2).toBeLessThan(rect.maxZ);
    }
  });

  it('keeps islands apart and connects every door', () => {
    const { islands } = layout;
    for (const a of islands) {
      for (const b of islands) {
        if (a.index >= b.index) continue;
        const apart = a.rect.maxX < b.rect.minX || b.rect.maxX < a.rect.minX || a.rect.maxZ < b.rect.minZ || b.rect.maxZ < a.rect.minZ;
        expect(apart).toBe(true);
      }
    }
    const [first] = layout.parcels;
    const samples = layout.parcels.filter((_, index) => index % Math.ceil(layout.parcels.length / 60) === 0);
    for (const parcel of samples) {
      expect(shortestPath(layout.graph, first?.doorNode ?? -1, parcel.doorNode), parcel.label).not.toBeNull();
    }
  });
});

describe('scale', () => {
  it('plans 10,000 entries in time and groups what does not fit', () => {
    const snapshot = snapshotOf(synthetic(10_000));
    const start = performance.now();
    const layout = planCity(snapshot);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(layout.parcels.length).toBeLessThanOrEqual(BUDGET.desktop);
    expect(layout.parcelByPath.size).toBe(10_000);
    expect(layout.parcels.some((parcel) => parcel.kind === 'group' && parcel.paths.length > 1)).toBe(true);
    expect(planCity(snapshot, BUDGET.compact).parcels.length).toBeLessThanOrEqual(BUDGET.compact);
  });

  it('gives every file of a pull request its own building, however small the city', () => {
    const snapshot = snapshotOf(synthetic(3000));
    const paths = snapshot.files.filter((_, i) => i % 60 === 0).map(({ path }) => path);
    const files = paths.map((path) => ({ path, previousPath: null, status: 'modified', additions: 1, deletions: 1, hunks: null }) as const);
    const layout = planCity({ ...snapshot, change: { number: 1, title: '', author: null, state: 'open', files, total: files.length, outdated: false } }, BUDGET.compact);
    for (const path of paths) expect(layout.parcels[layout.parcelByPath.get(path) ?? -1]?.paths).toEqual([path]);
    expect(layout.parcels.length).toBeLessThanOrEqual(BUDGET.compact);
    expect(layout.parcelByPath.size).toBe(3000);
  });
});

/** Pairs of overlapping buildings, found by a sweep along x. */
function overlaps({ parcels }: CityLayout): string[] {
  const sorted = [...parcels].sort((a, b) => a.x - a.width / 2 - (b.x - b.width / 2));
  const found: string[] = [];
  sorted.forEach((a, i) => {
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (!b || b.x - b.width / 2 >= a.x + a.width / 2) break;
      if (Math.abs(a.z - b.z) < (a.depth + b.depth) / 2) found.push(`${a.label} / ${b.label}`);
    }
  });
  return found;
}
