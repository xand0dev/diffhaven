import type { CityLayout } from '../../../domain/types.ts';
import { QUAY_EDGE } from '../../../layout/metrics.ts';

export interface Spot {
  readonly x: number;
  readonly z: number;
}

const SPACING = 17;

/** Lamps stand along the quays and at the kerbs, clear of doors, bridge heads and walkers. */
export function placeLamps(layout: CityLayout): Spot[] {
  const lamps: Spot[] = [];
  const doors = layout.parcels.map((parcel) => parcel.door);
  const free = (spot: Spot) =>
    layout.bridges.every((b) =>
      b.axis === 'x'
        ? Math.abs(spot.z - b.a.z) > 3.4 || spot.x < b.a.x - 9 || spot.x > b.b.x + 9
        : Math.abs(spot.x - b.a.x) > 3.4 || spot.z < b.a.z - 9 || spot.z > b.b.z + 9,
    ) &&
    layout.piers.every((pier) => Math.hypot(pier.position.x - spot.x, pier.position.z - 4.5 - spot.z) > 3.6) &&
    doors.every((door) => Math.hypot(door.x - spot.x, door.z - spot.z) > 2.6);
  const along = (from: number, to: number, place: (at: number) => Spot) => {
    const count = Math.max(1, Math.round((to - from) / SPACING));
    for (let i = 0; i < count; i++) {
      const spot = place(from + ((i + 0.5) / count) * (to - from));
      if (free(spot)) lamps.push(spot);
    }
  };
  const inset = QUAY_EDGE * 0.45;
  for (const { rect, blocks } of layout.islands) {
    along(rect.minX + 4, rect.maxX - 4, (x) => ({ x, z: rect.maxZ - inset }));
    along(rect.minX + 4, rect.maxX - 4, (x) => ({ x, z: rect.minZ + inset }));
    along(rect.minZ + 8, rect.maxZ - 8, (z) => ({ x: rect.minX + inset, z }));
    along(rect.minZ + 8, rect.maxZ - 8, (z) => ({ x: rect.maxX - inset, z }));
    for (const block of blocks) {
      const spots = [
        { x: block.rect.minX - 1.2, z: block.rect.maxZ + 1.2 },
        { x: block.rect.maxX + 1.2, z: block.rect.minZ - 1.2 },
      ];
      lamps.push(...spots.filter(free));
    }
  }
  return lamps;
}
