import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry } from 'three';
import { planCity } from '../../src/layout/index.ts';
import { landsAt, quartersAt, signposts } from '../../src/layout/signposts.ts';
import { Waterway } from '../../src/layout/waterway.ts';
import { landmarkCubes } from '../../src/scene/themes/blocks/voxels.ts';
import { crossingsOf } from '../../src/scene/themes/canals.ts';
import { coarse, trianglesOf } from '../../src/scene/themes/coarse.ts';
import { cut } from '../../src/scene/themes/pieces.ts';
import { sandAt, sandHeight, toShore } from '../../src/scene/themes/shores.ts';
import { snapshotOf } from './support.ts';

const many = (folder: string, count: number, name = (i: number) => `file${i}.ts`) => Array.from({ length: count }, (_, i) => `${folder}/${name(i)}`);
const layout = planCity(snapshotOf([
  'README.md', 'package.json',
  ...many('docs', 26, (i) => `page${i}.md`), ...many('src/engine', 70), ...many('src/shell', 60), ...many('test', 34, (i) => `case${i}.test.ts`),
  ...many('assets', 24, (i) => `picture${i}.png`), ...many('examples', 24, (i) => `sample${i}.ts`), ...many('tools', 40),
]));
const of = (label: string) => layout.islands.filter((island) => island.label === label || island.label.startsWith(`${label}/`));

describe('districts', () => {
  it('get their character from their files, and from nothing else', () => {
    expect(new Set(of('docs').map(({ character }) => character))).toEqual(new Set(['gardens']));
    expect(new Set(of('test').map(({ character }) => character))).toEqual(new Set(['shipyard']));
    expect(new Set(of('assets').map(({ character }) => character))).toEqual(new Set(['docks']));
    expect(new Set(of('examples').map(({ character }) => character))).toEqual(new Set(['village']));
    expect(new Set(of('tools').map(({ character }) => character))).toEqual(new Set(['town']));
    expect(layout.islands.find(({ label }) => label === '')?.character).toBe('market');
  });

  it('are not all painted alike', () => {
    expect(new Set(layout.islands.map(({ tone }) => tone)).size).toBeGreaterThan(3);
  });

  it('have landmarks that stand on squares and touch no house', () => {
    expect(layout.landmarks.length).toBeGreaterThan(2);
    for (const { island, x, z, radius } of layout.landmarks) {
      const home = layout.islands[island] ?? expect.fail('a landmark at sea');
      expect(home.squares.some(({ minX, maxX, minZ, maxZ }) => x > minX && x < maxX && z > minZ && z < maxZ)).toBe(true);
      for (const parcel of layout.parcels) {
        const away = Math.hypot(Math.max(0, Math.abs(parcel.x - x) - parcel.width / 2), Math.max(0, Math.abs(parcel.z - z) - parcel.depth / 2));
        expect(away).toBeGreaterThan(radius * 0.9);
      }
    }
  });

  it('are named once, over their largest quarter', () => {
    const named = signposts(layout);
    for (const { label, parcels } of layout.islands) {
      const bearer = layout.islands[named.get(label) ?? -1] ?? expect.fail(`nobody carries ${label}`);
      expect(bearer.parcels.length).toBeGreaterThanOrEqual(parcels.length);
    }
  });
});

describe('piers', () => {
  it('serve every quarter, and the boat lands where the way of the visitor ends', () => {
    const waterway = new Waterway(layout);
    for (const { index, parcels, pier } of layout.islands) {
      expect(layout.piers.some(({ island }) => island === pier)).toBe(true);
      expect(waterway.berthOf(index)?.pier.island).toBe(pier);
      expect(quartersAt(layout, pier).map((island) => island.index)).toContain(index);
      for (const parcel of parcels) expect(landsAt(layout, pier, parcel)).toBe(true);
    }
    expect(landsAt(layout, 0, -1)).toBe(false);
  });
});

describe('shores', () => {
  it('fall from the stones into the water', () => {
    expect(sandHeight(-0.25)).toBeGreaterThan(1);
    expect(sandHeight(1.05)).toBeLessThan(0);
    for (let share = -0.2; share < 2.5; share += 0.1) expect(sandHeight(share + 0.1)).toBeLessThan(sandHeight(share));
  });

  it('have sand before beaches and none before quays', () => {
    for (const island of layout.islands) {
      const { land, rect } = island;
      const middle = (land.minZ + land.maxZ) / 2;
      expect(sandAt(island, land.minX, middle) > 0).toBe(rect.minX < land.minX);
      expect(toShore(island, land.minX - 40, middle, 0)).toBeGreaterThan(15);
      expect(toShore(island, (land.minX + land.maxX) / 2, middle, 0)).toBeLessThan(0);
    }
  });
});

describe('what hangs over canals', () => {
  it('spans water and keeps clear of bridges', () => {
    for (const { x, z, wide } of crossingsOf(layout)) {
      expect(wide).toBeGreaterThan(4);
      for (const { land } of layout.islands) expect(x > land.minX && x < land.maxX && z > land.minZ && z < land.maxZ).toBe(false);
    }
  });
});

describe('shapes for far away', () => {
  /** A fence of thin upright bars. */
  const fence = (bars: number): BufferGeometry => {
    const position = Array.from({ length: bars }, (_, i) => [i, 0, 0, i + 0.1, 0, 0, i + 0.1, 1, 0, i, 0, 0, i + 0.1, 1, 0, i, 1, 0]).flat();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.map((_, i) => (i % 3 === 2 ? 1 : 0))), 3));
    geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(position.length / 3), 1));
    return geometry;
  };
  const area = (geometry: BufferGeometry) => {
    const at = geometry.getAttribute('position');
    let sum = 0;
    for (let i = 0; i < at.count; i += 3) sum += Math.abs((at.getX(i + 1) - at.getX(i)) * (at.getY(i + 2) - at.getY(i)) - (at.getX(i + 2) - at.getX(i)) * (at.getY(i + 1) - at.getY(i))) / 2;
    return sum;
  };

  it('have fewer pieces that cover as much', () => {
    const fine = fence(400);
    const simple = coarse(fine, { mark: 'aPart', grain: () => 0.4 });
    expect(trianglesOf(simple)).toBeLessThan(trianglesOf(fine) / 3);
    expect(area(simple) / area(fine)).toBeGreaterThan(0.95);
    expect(area(simple) / area(fine)).toBeLessThan(1.05);
  });

  it('are cut into pieces without losing a triangle', () => {
    const fine = fence(400);
    const pieces = cut(fine);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.reduce((sum, piece) => sum + trianglesOf(piece), 0)).toBe(trianglesOf(fine));
    for (const piece of pieces) expect(piece.getAttribute('position')).toBe(fine.getAttribute('position'));
  });
});

describe('landmarks in blocks', () => {
  it('are made of a few hundred cubes, none of them red', () => {
    for (const kind of ['market', 'town', 'gardens', 'shipyard', 'docks', 'village'] as const) {
      const cubes = landmarkCubes(kind);
      expect(cubes.length).toBeGreaterThan(200);
      expect(cubes.length).toBeLessThan(1200);
      expect(cubes.every(({ red }) => red === undefined)).toBe(true);
    }
  });
});
