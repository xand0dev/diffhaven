import type { CityLayout, Island } from '../../../domain/types.ts';
import { freeSpots } from '../harbour/lamps.ts';

/** People keep to one side of a street, up to this far from its middle. */
const WALK = 3.95;
/** The corners of an island are cut. */
const CHAMFER = 3.4;

interface Way {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

/** What of an island is still free. Whoever takes a place keeps others off it. */
export class Yard {
  private readonly island: Island;
  private readonly ways: readonly Way[];
  private readonly houses: CityLayout['parcels'];
  private readonly open: ReturnType<typeof freeSpots>;
  private readonly taken: { readonly x: number; readonly z: number; readonly room: number }[] = [];

  constructor(layout: CityLayout, island: Island, open: ReturnType<typeof freeSpots>) {
    this.island = island;
    this.open = open;
    this.houses = island.parcels.flatMap((index) => layout.parcels[index] ?? []);
    const { minX, maxX, minZ, maxZ } = island.rect;
    const { nodes, edges } = layout.graph;
    this.ways = nodes.flatMap(({ x, z }, from) => {
      if (x < minX - 1 || x > maxX + 1 || z < minZ - 1 || z > maxZ + 1) return [];
      return (edges[from] ?? []).flatMap(({ to, kind }) => {
        const end = nodes[to];
        // The last steps to a door are kept free by the door itself.
        return end && to > from && kind !== 'door' && kind !== 'bridge' ? [{ ax: x, az: z, bx: end.x, bz: end.z }] : [];
      });
    });
  }

  /** Whether something with this radius can stand here without being in anybody's way. */
  free(x: number, z: number, room: number): boolean {
    const { minX, maxX, minZ, maxZ } = this.island.rect;
    const [left, right, back, front] = [x - minX, maxX - x, z - minZ, maxZ - z];
    if (Math.min(left, right, back, front) < room + 0.25) return false;
    if (Math.min(left, right) + Math.min(back, front) < CHAMFER + (room + 0.25) * Math.SQRT2) return false;
    if (!this.open({ x, z }, room * 0.5)) return false;
    if (this.houses.some((house) => Math.abs(x - house.x) < house.width / 2 + room && Math.abs(z - house.z) < house.depth / 2 + room)) return false;
    if (this.taken.some((other) => Math.hypot(other.x - x, other.z - z) < other.room + room)) return false;
    return this.ways.every(({ ax, az, bx, bz }) => {
      const length = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length));
      return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) > WALK + room * 0.8;
    });
  }

  /** Takes a place when it is free. */
  take(x: number, z: number, room: number): boolean {
    if (!this.free(x, z, room)) return false;
    this.taken.push({ x, z, room });
    return true;
  }
}
