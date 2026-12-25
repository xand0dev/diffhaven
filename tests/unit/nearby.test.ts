import { describe, expect, it } from 'vitest';
import type { CityLayout, Rect } from '../../src/domain/types.ts';
import { planCity } from '../../src/layout/index.ts';
import { grown, Nearby } from '../../src/layout/nearby.ts';
import { freeSpots, type Spot } from '../../src/scene/themes/harbour/lamps.ts';
import { snapshotOf, synthetic } from './support.ts';

/** Places on a grid that never falls together with the cells. */
function* places({ minX, maxX, minZ, maxZ }: Rect, step: number): Generator<Spot> {
  for (let x = minX; x <= maxX; x += step) for (let z = minZ; z <= maxZ; z += step) yield { x, z };
}

describe('things by their place', () => {
  const areas: Rect[] = Array.from({ length: 60 }, (_, i) => {
    const [x, z] = [((i * 37) % 160) - 80, ((i * 61) % 140) - 70];
    return { minX: x, maxX: x + ((i * 7) % 30), minZ: z, maxZ: z + ((i * 11) % 24) };
  });
  const nearby = new Nearby<Rect>();
  for (const area of areas) nearby.add(area, area);
  const holds = ({ minX, maxX, minZ, maxZ }: Rect, { x, z }: Spot) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;

  it('are all found where their area reaches', () => {
    let found = 0;
    for (const place of places({ minX: -90, maxX: 120, minZ: -80, maxZ: 110 }, 1.7)) {
      const [expected, near] = [areas.filter((area) => holds(area, place)), nearby.at(place.x, place.z)];
      expect(near).toEqual(expect.arrayContaining(expected));
      expect(new Set(near).size).toBe(near.length);
      found += expected.length;
    }
    expect(found).toBeGreaterThan(1000);
  });

  it('are found up to the margin that was asked for', () => {
    const [door, wide] = [{ minX: -3, maxX: -3, minZ: 8, maxZ: 8 }, new Nearby<string>()];
    wide.add('door', grown(door, 12));
    expect(wide.at(-14.9, 19.9)).toEqual(['door']);
    expect(wide.at(30, 8)).toEqual([]);
  });
});

/** The same question, answered by looking at everything. */
const isFree = (layout: CityLayout, { x, z }: Spot, room: number): boolean =>
  layout.bridges.every(({ axis, a, b }) =>
    axis === 'x' ? Math.abs(z - a.z) > 3.4 + room || x < a.x - 9 || x > b.x + 9 : Math.abs(x - a.x) > 3.4 + room || z < a.z - 9 || z > b.z + 9,
  ) &&
  layout.piers.every(({ position }) => Math.hypot(position.x - x, position.z - 4.5 - z) > 3.6 + room) &&
  layout.parcels.every(({ door }) => Math.hypot(door.x - x, door.z - z) > 2.6 + room);

describe('a free spot', () => {
  it('is free of every door, pier and bridge of the city', () => {
    const layout = planCity(snapshotOf(synthetic(400)));
    const open = freeSpots(layout);
    const answers = [0, 0.7, 2].map((room) => {
      let free = 0;
      let all = 0;
      for (const spot of places(layout.bounds, 2.3)) {
        const expected = isFree(layout, spot, room);
        if (open(spot, room) !== expected) expect.fail(`${spot.x}, ${spot.z} with ${room} m of room should be ${expected ? 'free' : 'taken'}`);
        free += Number(expected);
        all++;
      }
      return free / all;
    });
    // The question is a real one: some places are taken, and more of them when more room is asked for.
    expect(answers[0]).toBeLessThan(1);
    expect(answers[1]).toBeLessThan(answers[0] ?? 0);
    expect(answers[2]).toBeLessThan(answers[1] ?? 0);
  });
});
