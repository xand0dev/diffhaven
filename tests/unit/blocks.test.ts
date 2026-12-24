import { describe, expect, it } from 'vitest';
import { planCity } from '../../src/layout/index.ts';
import { QUAY_Y } from '../../src/layout/metrics.ts';
import { buildingCubes, groundCubes, stackOf } from '../../src/scene/themes/blocks/plan.ts';
import { snapshotOf, synthetic } from './support.ts';

const layout = planCity(snapshotOf([...synthetic(160), 'README.md', 'package.json']));

describe('the city in blocks', () => {
  it('builds the same cubes for the same city', () => {
    const again = planCity(snapshotOf([...synthetic(160), 'README.md', 'package.json'].reverse()));
    expect(buildingCubes(again, new Set())).toEqual(buildingCubes(layout, new Set()));
    expect(groundCubes(again)).toEqual(groundCubes(layout));
  });

  it('keeps every building inside its parcel and as high as it was planned', () => {
    const tops = new Map<number, number>();
    for (const cube of buildingCubes(layout, new Set())) {
      const parcel = layout.parcels[cube.parcel ?? -1] ?? expect.fail('a cube of no building');
      expect(Math.abs(cube.x - parcel.x) + cube.width / 2).toBeLessThanOrEqual(parcel.width / 2 + 1e-6);
      expect(Math.abs(cube.z - parcel.z) + cube.depth / 2).toBeLessThanOrEqual(parcel.depth / 2 + 1e-6);
      tops.set(parcel.index, Math.max(tops.get(parcel.index) ?? 0, cube.y + cube.height / 2 - QUAY_Y));
    }
    for (const { index, height } of layout.parcels) {
      expect(tops.get(index)).toBeLessThanOrEqual(height);
      expect(tops.get(index)).toBeGreaterThan(height * 0.6);
    }
  });

  it('tells kinds of files apart by their outline', () => {
    const outline = (kind: string) => {
      const parcel = layout.parcels.find((item) => item.kind === kind) ?? expect.fail(`no ${kind}`);
      const { across, deep, high, column } = stackOf({ ...parcel, width: 9, depth: 9, height: 14 }, 1.45);
      return Array.from({ length: across * deep }, (_, i) => high - column(i % across, Math.floor(i / across)));
    };
    const [tower, library, workshop, warehouse] = ['tower', 'library', 'workshop', 'warehouse'].map(outline);
    expect(new Set(warehouse)).toEqual(new Set([0]));
    expect(new Set([tower, library, workshop, warehouse].map(String)).size).toBe(4);
  });

  it('puts red on buildings of the last commit only', () => {
    const cubes = buildingCubes(layout, new Set([3]));
    expect(new Set(cubes.filter(({ red }) => red).map(({ parcel }) => parcel))).toEqual(new Set([3]));
  });

  it('gives a large project larger cubes instead of more', () => {
    const large = planCity(snapshotOf(synthetic(3000)));
    expect(buildingCubes(large, new Set()).length).toBeLessThan(45_000);
    expect(groundCubes(large).length).toBeLessThan(16_000);
  });
});
