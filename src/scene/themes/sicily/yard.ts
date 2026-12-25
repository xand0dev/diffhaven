import type { CityLayout, Island, Rect } from '../../../domain/types.ts';
import type { freeSpots, Spot } from '../harbour/lamps.ts';
import { gardensOf } from './ground.ts';

/** People keep to one side of a street, up to this far from its middle. */
const WALK = 3.95;
/** The corners of an island are cut. */
const CHAMFER = 3.4;
/** Metres between the places that are tried when something needs much room. */
const GRID = 1.4;

interface Way {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

function nearestOn({ ax, az, bx, bz }: Way, x: number, z: number): Spot & { readonly away: number } {
  const length = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length));
  const [px, pz] = [ax + (bx - ax) * t, az + (bz - az) * t];
  return { x: px, z: pz, away: Math.hypot(x - px, z - pz) };
}

/** What of an island is still free. Whoever takes a place keeps others off it. */
export class Yard {
  private readonly island: Island;
  private readonly ways: readonly Way[];
  /** Houses and the gardens behind them. */
  private readonly closed: readonly Rect[];
  /** Tells whether doors, bridges and piers are clear of a place. */
  readonly open: ReturnType<typeof freeSpots>;
  private grid: readonly (Spot & { readonly clear: number })[] | null = null;
  private readonly taken: { readonly x: number; readonly z: number; readonly room: number }[] = [];

  constructor(layout: CityLayout, island: Island, open: ReturnType<typeof freeSpots>, lamps: readonly Spot[]) {
    this.island = island;
    this.open = open;
    const houses = island.parcels.flatMap((index) => layout.parcels[index] ?? []);
    this.closed = [
      ...houses.map(({ x, z, width, depth }) => ({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 })),
      ...gardensOf(island.blocks),
    ];
    const { minX, maxX, minZ, maxZ } = island.rect;
    for (const { x, z } of lamps) if (x > minX && x < maxX && z > minZ && z < maxZ) this.claim(x, z, 0.4);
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
    return this.clear(x, z) >= room && this.besideOthers(x, z) >= room && this.open({ x, z }, room * 0.5);
  }

  /** The largest radius that houses, streets and the edge leave here. */
  private clear(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.island.rect;
    const [across, along] = [Math.min(x - minX, maxX - x), Math.min(z - minZ, maxZ - z)];
    let least = Math.min(across, along, (across + along - CHAMFER) / Math.SQRT2) - 0.25;
    if (least <= 0) return 0;
    for (const box of this.closed) least = Math.min(least, Math.max(box.minX - x, x - box.maxX, box.minZ - z, z - box.maxZ));
    for (const way of this.ways) least = Math.min(least, (nearestOn(way, x, z).away - WALK) / 0.8);
    return least;
  }

  private besideOthers(x: number, z: number): number {
    return this.taken.reduce((least, other) => Math.min(least, Math.hypot(other.x - x, other.z - z) - other.room), Infinity);
  }

  /** Takes a place when it is free. */
  take(x: number, z: number, room: number): boolean {
    if (!this.free(x, z, room)) return false;
    this.claim(x, z, room);
    return true;
  }

  /** Takes a place for something that stands there already. */
  claim(x: number, z: number, room: number): void {
    this.taken.push({ x, z, room });
  }

  /** Finds and takes the place with the most room around it, or nothing when no place has as much as this. */
  widest(room: number): Spot | null {
    this.grid ??= this.measure();
    let best: Spot | null = null;
    let most = room;
    for (const { x, z, clear } of this.grid) {
      if (clear <= most) continue;
      const least = Math.min(clear, this.besideOthers(x, z), 4);
      if (least > most && this.open({ x, z }, room * 0.5)) [best, most] = [{ x, z }, least];
    }
    if (best) this.claim(best.x, best.z, room);
    return best;
  }

  private measure(): (Spot & { readonly clear: number })[] {
    const { minX, maxX, minZ, maxZ } = this.island.rect;
    const grid = [];
    for (let x = minX + 1; x < maxX; x += GRID) for (let z = minZ + 1; z < maxZ; z += GRID) {
      const clear = this.clear(x, z);
      if (clear > 1) grid.push({ x, z, clear });
    }
    return grid;
  }

  /** The turn that makes something look at the nearest street. */
  towardsWay({ x, z }: Spot): number {
    let best = { away: Infinity, x, z };
    for (const way of this.ways) {
      const found = nearestOn(way, x, z);
      if (found.away < best.away) best = found;
    }
    return Math.atan2(best.x - x, best.z - z);
  }

  /** The four edges. `at` counts metres along one and out over the water, `turn` looks at the water. */
  sides(): readonly { readonly length: number; readonly turn: number; readonly at: (s: number, out: number) => Spot }[] {
    const { minX, maxX, minZ, maxZ } = this.island.rect;
    return [
      { length: maxX - minX, turn: 0, at: (s, out) => ({ x: minX + s, z: maxZ + out }) },
      { length: maxX - minX, turn: Math.PI, at: (s, out) => ({ x: minX + s, z: minZ - out }) },
      { length: maxZ - minZ, turn: Math.PI / 2, at: (s, out) => ({ x: maxX + out, z: minZ + s }) },
      { length: maxZ - minZ, turn: -Math.PI / 2, at: (s, out) => ({ x: minX - out, z: minZ + s }) },
    ];
  }
}
