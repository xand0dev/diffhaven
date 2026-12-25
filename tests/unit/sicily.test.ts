import { describe, expect, it } from 'vitest';
import type { CityLayout, Parcel } from '../../src/domain/types.ts';
import { planCity } from '../../src/layout/index.ts';
import { QUAY_Y } from '../../src/layout/metrics.ts';
import { freeSpots, placeLamps } from '../../src/scene/themes/harbour/lamps.ts';
import { ARCHITECTURE, DESIGNS, designOf, edgeOf, storeysOf } from '../../src/scene/themes/sicily/architecture.ts';
import { furnish } from '../../src/scene/themes/sicily/dressing.ts';
import { plantGardens } from '../../src/scene/themes/sicily/gardens.ts';
import { balconiesOf } from '../../src/scene/themes/sicily/homes.ts';
import { Yard } from '../../src/scene/themes/sicily/yard.ts';
import { snapshotOf, synthetic } from './support.ts';

const paths = [...synthetic(160), 'README.md', 'package.json'];
const layout = planCity(snapshotOf(paths));

/** Everything that people have carried out and planted, by kind. */
function dress(city: CityLayout) {
  const lamps = placeLamps(city);
  const open = freeSpots(city);
  const yards = city.islands.map((island) => new Yard(city, island, open, lamps));
  const { wares } = furnish(city, yards, lamps);
  const beds = plantGardens(city, yards);
  return [...wares.map(({ kind, places }) => ({ kind, places })), ...beds.map(({ grow, places }) => ({ kind: grow.name, places }))];
}

/** Metres from a place to the middle of the nearest street. */
function toStreet({ nodes, edges }: CityLayout['graph'], x: number, z: number): number {
  let least = Infinity;
  nodes.forEach((from, i) => {
    for (const { to, kind } of edges[i] ?? []) {
      const end = nodes[to];
      if (!end || kind === 'door') continue;
      const [dx, dz] = [end.x - from.x, end.z - from.z];
      const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
      // Bridges are narrower than streets, and so are the crowds before them.
      least = Math.min(least, Math.hypot(x - from.x - dx * t, z - from.z - dz * t) + (kind === 'bridge' ? 0.6 : 0));
    }
  });
  return least;
}

describe('the city in Sicily', () => {
  it('is dressed in the same way for the same city', () => {
    expect(dress(planCity(snapshotOf([...paths].reverse())))).toEqual(dress(layout));
  });

  it('keeps every house inside its parcel and exactly as high as it was planned', () => {
    const tall = [...layout.parcels, { ...(layout.parcels[0] as Parcel), kind: 'tower', height: 30 }, { ...(layout.parcels[0] as Parcel), kind: 'group', height: 14 }, { ...(layout.parcels[0] as Parcel), kind: 'library', height: 6 }] as const;
    const seen = new Set<string>();
    for (const parcel of tall) {
      const design = designOf(parcel);
      if (seen.has(design.build.name)) continue;
      seen.add(design.build.name);
      const geometry = design.build();
      const [at, anchor] = [geometry.getAttribute('position'), geometry.getAttribute('aAnchor')];
      const { step } = storeysOf(parcel, design);
      let top = 0;
      for (let i = 0; i < at.count; i++) {
        const y = at.getY(i);
        const height = [y * parcel.height, y, parcel.height + y, step + y][anchor.getX(i)] ?? expect.fail('a level of no kind');
        expect(Math.abs(at.getX(i))).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(Math.abs(at.getZ(i))).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(height).toBeGreaterThan(-1e-6);
        top = Math.max(top, height);
      }
      expect(top).toBeCloseTo(parcel.height, 1);
      geometry.dispose();
    }
    expect(seen.size).toBe(DESIGNS.length);
  });

  it('gives each kind of file designs of its own', () => {
    const all = Object.values(ARCHITECTURE).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const parcel of layout.parcels) expect(ARCHITECTURE[parcel.kind]).toContain(designOf(parcel));
  });

  it('leaves the streets to the people and the doors to those who open them', () => {
    for (const { kind, places } of dress(layout)) {
      // Lamps have stood at the kerbs since the first look, and walkers know them.
      const kerb = kind === 'lamp' ? 2.2 : 3.95;
      for (const { x, y, z } of places) {
        if (Math.abs(y - QUAY_Y) > 0.5) continue;
        expect(toStreet(layout.graph, x, z), kind).toBeGreaterThan(kerb);
        for (const { door } of layout.parcels) expect(Math.hypot(door.x - x, door.z - z), kind).toBeGreaterThan(1.2);
      }
    }
  });

  it('hangs balconies and flowers on the house they belong to', () => {
    for (const parcel of layout.parcels) {
      const design = designOf(parcel);
      expect(edgeOf(parcel, design)).toBeGreaterThan(3);
      expect(edgeOf(parcel, design)).toBeLessThan(parcel.height);
      for (const { x, y, z } of balconiesOf(parcel).places) {
        expect(Math.abs(x)).toBeLessThan(parcel.width / 2);
        expect(y + 2.4).toBeLessThan(parcel.height);
        expect(z).toBeLessThanOrEqual(parcel.depth / 2);
      }
    }
  });
});
