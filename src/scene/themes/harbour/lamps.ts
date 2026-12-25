import type { CityLayout } from '../../../domain/types.ts';
import { QUAY_EDGE } from '../../../layout/metrics.ts';
import { grown, Nearby } from '../../../layout/nearby.ts';

export interface Spot {
  readonly x: number;
  readonly z: number;
}

const SPACING = 17;

/** More room than this is never asked for. */
const MOST = 2;

/** Tells whether something can stand here without blocking a door, a bridge head, a pier or a walker. */
export function freeSpots(layout: CityLayout): (spot: Spot, room?: number) => boolean {
  const blocked = new Nearby<(spot: Spot, room: number) => boolean>();
  const around = ({ x, z }: Spot, radius: number) => {
    const area = { minX: x, maxX: x, minZ: z, maxZ: z };
    blocked.add((spot, room) => Math.hypot(x - spot.x, z - spot.z) <= radius + room, grown(area, radius + MOST));
  };
  for (const { axis, a, b } of layout.bridges) {
    const [half, far] = [3.4 + MOST, 9];
    if (axis === 'x') blocked.add((spot, room) => Math.abs(spot.z - a.z) <= 3.4 + room && spot.x >= a.x - far && spot.x <= b.x + far, { minX: a.x - far, maxX: b.x + far, minZ: a.z - half, maxZ: a.z + half });
    else blocked.add((spot, room) => Math.abs(spot.x - a.x) <= 3.4 + room && spot.z >= a.z - far && spot.z <= b.z + far, { minX: a.x - half, maxX: a.x + half, minZ: a.z - far, maxZ: b.z + far });
  }
  for (const { position } of layout.piers) around({ x: position.x, z: position.z - 4.5 }, 3.6);
  for (const { door } of layout.parcels) around(door, 2.6);
  return (spot, room = 0) => !blocked.at(spot.x, spot.z).some((blocks) => blocks(spot, room));
}

/** Lamps stand along the quays and at the kerbs, clear of doors, bridge heads and walkers. */
export function placeLamps(layout: CityLayout): Spot[] {
  const lamps: Spot[] = [];
  const free = freeSpots(layout);
  const along = (from: number, to: number, place: (at: number) => Spot) => {
    const count = Math.max(1, Math.round((to - from) / SPACING));
    for (let i = 0; i < count; i++) {
      const spot = place(from + ((i + 0.5) / count) * (to - from));
      if (free(spot)) lamps.push(spot);
    }
  };
  const inset = QUAY_EDGE * 0.45;
  for (const { land: rect, blocks } of layout.islands) {
    along(rect.minX + 4, rect.maxX - 4, (x) => ({ x, z: rect.maxZ - inset }));
    along(rect.minX + 4, rect.maxX - 4, (x) => ({ x, z: rect.minZ + inset }));
    along(rect.minZ + 8, rect.maxZ - 8, (z) => ({ x: rect.minX + inset, z }));
    along(rect.minZ + 8, rect.maxZ - 8, (z) => ({ x: rect.maxX - inset, z }));
    for (const block of blocks) {
      const spots = [
        // On the kerb of the street, not in the alley, which may be narrow.
        { x: block.rect.minX + 1.2, z: block.rect.maxZ + 1.2 },
        { x: block.rect.maxX - 1.2, z: block.rect.minZ - 1.2 },
      ];
      lamps.push(...spots.filter(free));
    }
  }
  return lamps;
}
