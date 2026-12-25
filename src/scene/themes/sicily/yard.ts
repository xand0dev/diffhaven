import type { Character, CityLayout, Island, Rect } from '../../../domain/types.ts';
import { grown, Nearby } from '../../../layout/nearby.ts';
import type { freeSpots, Spot } from '../harbour/lamps.ts';
import { beachesOf } from '../shores.ts';
import { gardensOf } from './ground.ts';

/** People keep to one side of a street, up to this far from its middle. */
const WALK = 3.95;
/** The corners of an island are cut. */
const CHAMFER = 3.4;
/** Metres between the places that are tried when something needs much room. */
const GRID = 1.4;
/** The most room that a place is worth, and a little more than that: what is farther away does not matter. */
const ENOUGH = 4;
const FAR = 5;
/** A street is worth less than its distance, so that things may stand a little closer to it. */
const STREET = 0.8;

export interface Side {
  readonly beach: number;
  readonly length: number;
  readonly turn: number;
  readonly at: (s: number, out: number) => Spot;
}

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
  private readonly passing = new Nearby<Way>();
  /** Houses and the gardens behind them. */
  private readonly closed = new Nearby<Rect>();
  /** Tells whether doors, bridges and piers are clear of a place. */
  readonly open: ReturnType<typeof freeSpots>;
  private grid: readonly (Spot & { readonly clear: number })[] | null = null;
  private readonly taken = new Nearby<{ readonly x: number; readonly z: number; readonly room: number }>();

  constructor(layout: CityLayout, island: Island, open: ReturnType<typeof freeSpots>, lamps: readonly Spot[]) {
    this.island = island;
    this.open = open;
    const houses = island.parcels.flatMap((index) => layout.parcels[index] ?? []);
    for (const { x, z, width, depth } of houses) this.close({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
    for (const garden of gardensOf(island.blocks)) this.close(garden);
    const { minX, maxX, minZ, maxZ } = island.land;
    for (const { x, z } of lamps) if (x > minX && x < maxX && z > minZ && z < maxZ) this.claim(x, z, 0.4);
    for (const { island: home, x, z, radius } of layout.landmarks) if (home === island.index) this.claim(x, z, radius);
    // Nobody stands in a pond.
    if (island.character === 'gardens') for (const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } of island.squares) this.claim((x0 + x1) / 2, (z0 + z1) / 2, 11.4);
    const { nodes, edges } = layout.graph;
    this.ways = nodes.flatMap(({ x, z }, from) => {
      if (x < minX - 1 || x > maxX + 1 || z < minZ - 1 || z > maxZ + 1) return [];
      return (edges[from] ?? []).flatMap(({ to, kind }) => {
        const end = nodes[to];
        // The last steps to a door are kept free by the door itself.
        return end && to > from && kind !== 'door' && kind !== 'bridge' ? [{ ax: x, az: z, bx: end.x, bz: end.z }] : [];
      });
    });
    for (const way of this.ways) {
      const { ax, az, bx, bz } = way;
      this.passing.add(way, grown({ minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) }, WALK + FAR * STREET));
    }
  }

  private close(area: Rect): void {
    this.closed.add(area, grown(area, FAR));
  }

  /** Whether something with this radius can stand here without being in anybody's way. */
  free(x: number, z: number, room: number): boolean {
    return this.clear(x, z) >= room && this.besideOthers(x, z) >= room && this.open({ x, z }, room * 0.5);
  }

  /** The largest radius that houses, streets and the edge leave here. Beyond `FAR` it is only known to be larger. */
  private clear(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.island.land;
    const [across, along] = [Math.min(x - minX, maxX - x), Math.min(z - minZ, maxZ - z)];
    let least = Math.min(across, along, (across + along - CHAMFER) / Math.SQRT2) - 0.25;
    if (least <= 0) return 0;
    for (const box of this.closed.at(x, z)) least = Math.min(least, Math.max(box.minX - x, x - box.maxX, box.minZ - z, z - box.maxZ));
    for (const way of this.passing.at(x, z)) least = Math.min(least, (nearestOn(way, x, z).away - WALK) / STREET);
    return least;
  }

  private besideOthers(x: number, z: number): number {
    return this.taken.at(x, z).reduce((least, other) => Math.min(least, Math.hypot(other.x - x, other.z - z) - other.room), Infinity);
  }

  /** Takes a place when it is free. */
  take(x: number, z: number, room: number): boolean {
    if (!this.free(x, z, room)) return false;
    this.claim(x, z, room);
    return true;
  }

  /** Takes a place for something that stands there already. */
  claim(x: number, z: number, room: number): void {
    this.taken.add({ x, z, room }, grown({ minX: x, maxX: x, minZ: z, maxZ: z }, room + FAR));
  }

  /** Finds and takes the place with the most room around it, or nothing when no place has as much as this. */
  widest(room: number): Spot | null {
    this.grid ??= this.measure();
    let best: Spot | null = null;
    let most = room;
    for (const { x, z, clear } of this.grid) {
      if (clear <= most) continue;
      const least = Math.min(clear, this.besideOthers(x, z), ENOUGH);
      if (least > most && this.open({ x, z }, room * 0.5)) [best, most] = [{ x, z }, least];
    }
    if (best) this.claim(best.x, best.z, room);
    return best;
  }

  private measure(): (Spot & { readonly clear: number })[] {
    const { minX, maxX, minZ, maxZ } = this.island.land;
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

  get index(): number {
    return this.island.index;
  }

  get character(): Character {
    return this.island.character;
  }

  get tone(): number {
    return this.island.tone;
  }

  /** Squares, without the room that a landmark needs. */
  get squares(): readonly Rect[] {
    return this.island.squares;
  }

  /** The edges. `at` counts metres along one and out over the water, `turn` looks at the water. `beach` tells how wide the sand is there. */
  sides(): readonly Side[] {
    const { minX, maxX, minZ, maxZ } = this.island.land;
    const { north, east, south, west } = beachesOf(this.island);
    return [
      { beach: south, length: maxX - minX, turn: 0, at: (s, out) => ({ x: minX + s, z: maxZ + out }) },
      { beach: north, length: maxX - minX, turn: Math.PI, at: (s, out) => ({ x: minX + s, z: minZ - out }) },
      { beach: east, length: maxZ - minZ, turn: Math.PI / 2, at: (s, out) => ({ x: maxX + out, z: minZ + s }) },
      { beach: west, length: maxZ - minZ, turn: -Math.PI / 2, at: (s, out) => ({ x: minX - out, z: minZ + s }) },
    ];
  }
}
