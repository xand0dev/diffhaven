import type { CityLayout, Pier, Rect, Vec3 } from '../domain/types.ts';
import { PIER_LENGTH, PIER_WIDTH } from './metrics.ts';
import { openSpan } from './bridges.ts';
import type { Route } from './route.ts';

/** Where a boat lies beside a pier, pointing out to the water. */
export interface Berth {
  readonly pier: Pier;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

export type Departure = Pick<Berth, 'x' | 'z' | 'heading'>;

interface Wall extends Rect {
  /** Radius of the corners. */
  readonly round: number;
}

interface Place {
  readonly x: number;
  readonly z: number;
}

const CELL = 3;
/** Open water that belongs to the harbour, around the islands. */
const APPROACHES = 84;
/** A course keeps at least this far from walls, and likes to keep further. */
const TIGHT = 2.1;
const EASY = 9;
/** Metres of free water that are enough to set off, and steps of five degrees to look for them on either side. */
const RUN = 90;
const TURNS = 15;
/** A boat that waits this near is still at its pier. */
const SHIFT = 13;

/** The harbour light stands outside every island, on its own rock. */
export function lighthouseOf({ bounds }: CityLayout): Place {
  return { x: bounds.maxX + 30, z: bounds.maxZ - (bounds.maxZ - bounds.minZ) * 0.22 };
}

/** The harbour as a boat sees it: walls, berths and the ways between them. */
export class Waterway {
  readonly berths: readonly Berth[];
  private readonly islands: CityLayout['islands'];
  private readonly walls: readonly Wall[];
  /** Bridges with the open span in the middle, which stops the eye but not the boat. */
  private readonly bridges: readonly Wall[];
  private readonly left: number;
  private readonly top: number;
  private readonly columns: number;
  private readonly rows: number;
  /** Distance to the nearest wall for each cell, no more than `EASY`. */
  private readonly room: Float32Array;

  constructor(layout: CityLayout) {
    this.walls = wallsOf(layout);
    this.islands = layout.islands;
    this.bridges = layout.bridges.map(({ a, b, axis, width }) => {
      const [sideX, sideZ] = axis === 'x' ? [0, width / 2] : [width / 2, 0];
      return {
        minX: Math.min(a.x, b.x) - sideX, maxX: Math.max(a.x, b.x) + sideX,
        minZ: Math.min(a.z, b.z) - sideZ, maxZ: Math.max(a.z, b.z) + sideZ,
        round: 0.3,
      };
    });
    this.berths = layout.piers.map((pier) => ({
      pier,
      x: pier.position.x + PIER_WIDTH / 2 + 3.2,
      z: pier.position.z + PIER_LENGTH / 2 + 3.5,
      heading: 0,
    }));
    const { bounds } = layout;
    this.left = bounds.minX - APPROACHES;
    this.top = bounds.minZ - APPROACHES;
    this.columns = Math.ceil((bounds.maxX - bounds.minX + 2 * APPROACHES) / CELL);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ + 2 * APPROACHES) / CELL);
    this.room = new Float32Array(this.columns * this.rows).fill(EASY);
    for (const wall of this.walls) {
      const [c0, c1] = [this.column(wall.minX - EASY), this.column(wall.maxX + EASY)];
      const [r0, r1] = [this.row(wall.minZ - EASY), this.row(wall.maxZ + EASY)];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const i = r * this.columns + c;
          this.room[i] = Math.min(this.room[i] ?? 0, outside(wall, this.xOf(c), this.zOf(r)));
        }
      }
    }
  }

  /** Metres from a place to the nearest wall; below zero inside one. */
  clear(x: number, z: number): number {
    let least = Infinity;
    for (const wall of this.walls) least = Math.min(least, outside(wall, x, z));
    return least;
  }

  /** The way out of the walls for a circle, or `null` when it stands free. */
  push(x: number, z: number, radius: number): Place | null {
    let [px, pz] = [0, 0];
    for (const wall of this.walls) {
      if (x < wall.minX - radius || x > wall.maxX + radius || z < wall.minZ - radius || z > wall.maxZ + radius) continue;
      const depth = radius - outside(wall, x, z);
      if (depth <= 0) continue;
      const e = 0.05;
      const nx = outside(wall, x + e, z) - outside(wall, x - e, z);
      const nz = outside(wall, x, z + e) - outside(wall, x, z - e);
      const length = Math.hypot(nx, nz) || 1;
      px += (nx / length) * depth;
      pz += (nz / length) * depth;
    }
    return px === 0 && pz === 0 ? null : { x: px, z: pz };
  }

  /** The berth from which people walk to an island. Those in the middle of narrow canals have no pier of their own. */
  berthOf(island: number): Berth | null {
    const serving = this.islands[island]?.pier;
    return this.berths.find(({ pier }) => pier.island === serving) ?? null;
  }

  nearestBerth(x: number, z: number): { readonly berth: Berth; readonly distance: number } | null {
    let best: { berth: Berth; distance: number } | null = null;
    for (const berth of this.berths) {
      const distance = Math.hypot(berth.x - x, berth.z - z);
      if (!best || distance < best.distance) best = { berth, distance };
    }
    return best;
  }

  /**
   * Where a boat waits to set off: near its berth, with a long free run before the bow and no bridge behind the
   * stern, where the eye of the visitor is.
   */
  departure({ x, z, heading }: Berth): Departure {
    let best: Departure = { x, z, heading };
    let most = -Infinity;
    for (let i = 0; i <= 2 * TURNS; i++) {
      // Straight ahead first, then a little further to either side, so that equal runs keep the smaller turn.
      const turn = heading + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 36);
      const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
      let run = 0;
      while (run < RUN && this.clear(x + dx * run, z + dz * run) > TIGHT) run++;
      for (let ahead = 0; ahead < Math.min(run, SHIFT); ahead++) {
        const place = { x: x + dx * ahead, z: z + dz * ahead, heading: turn };
        const value = run - ahead - (this.bridgeBehind(place) ? RUN : 0);
        if (value > most) [best, most] = [place, value];
      }
    }
    return best;
  }

  private bridgeBehind({ x, z, heading }: Departure): boolean {
    for (let back = 4; back <= 18; back += 2) {
      for (const bridge of this.bridges) if (outside(bridge, x - Math.sin(heading) * back, z - Math.cos(heading) * back) < 2.5) return true;
    }
    return false;
  }

  /** A way over water, or `null` when there is none. */
  course(from: Place, to: Place): Route | null {
    const cells = this.search(this.nearestOpen(from), this.nearestOpen(to));
    if (!cells) return null;
    const line = [from, ...cells.map((cell) => ({ x: this.xOf(cell % this.columns), z: this.zOf(Math.floor(cell / this.columns)) })), to];
    return sample(this.soften(this.tighten(line)));
  }

  private search(start: number, goal: number): number[] | null {
    if (start < 0 || goal < 0) return null;
    const { columns, rows, room } = this;
    const cost = new Float64Array(columns * rows).fill(Infinity);
    const previous = new Int32Array(columns * rows).fill(-1);
    const [gc, gr] = [goal % columns, Math.floor(goal / columns)];
    const heap = new Heap();
    cost[start] = 0;
    heap.push(0, start);
    for (let cell = heap.pop(); cell >= 0; cell = heap.pop()) {
      if (cell === goal) {
        const path = [];
        for (let at = goal; at >= 0; at = previous[at] ?? -1) path.push(at);
        return path.reverse();
      }
      const [c, r] = [cell % columns, Math.floor(cell / columns)];
      const base = cost[cell] ?? 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const [nc, nr] = [c + dc, r + dr];
          if ((dc === 0 && dr === 0) || nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
          const next = nr * columns + nc;
          const free = room[next] ?? 0;
          if (free < TIGHT) continue;
          const near = 1 - free / EASY;
          const reached = base + Math.hypot(dc, dr) * (1 + 2.5 * near * near);
          if (reached >= (cost[next] ?? 0) - 1e-6) continue;
          cost[next] = reached;
          previous[next] = cell;
          heap.push(reached + Math.hypot(nc - gc, nr - gr), next);
        }
      }
    }
    return null;
  }

  /** Pulls the stepped path straight wherever the straight way has as much room as the path itself. */
  private tighten(line: readonly Place[]): Place[] {
    const result = line.slice(0, 1);
    for (let i = 0; i < line.length - 1; ) {
      let next = i + 1;
      let room = EASY;
      for (let j = i + 2; j < line.length; j++) {
        const [a, b, through] = [line[i], line[j], line[j - 1]];
        if (!a || !b || !through) break;
        room = Math.min(room, this.roomAt(through));
        if (this.free(a, b, Math.min(room, 5.5) - 0.2)) next = j;
        else if (j - next > 14) break;
      }
      const chosen = line[next];
      if (chosen) result.push(chosen);
      i = next;
    }
    return result;
  }

  private soften(line: readonly Place[]): Place[] {
    const result: Place[] = [];
    line.forEach((corner, i) => {
      const [before, after] = [line[i - 1], line[i + 1]];
      if (!before || !after) return void result.push(corner);
      const [a, b] = [Math.hypot(before.x - corner.x, before.z - corner.z), Math.hypot(after.x - corner.x, after.z - corner.z)];
      // As wide a turn as the walls allow.
      for (let reach = Math.min(16, a / 2, b / 2); reach > 1; reach *= 0.6) {
        const [enter, leave] = [mix(corner, before, reach / a), mix(corner, after, reach / b)];
        if (!this.free(enter, leave, Math.min(3, this.roomAt(corner) - 0.2))) continue;
        for (let k = 0; k <= 8; k++) result.push(mix(mix(enter, corner, k / 8), mix(corner, leave, k / 8), k / 8));
        return;
      }
      result.push(corner);
    });
    return result;
  }

  private free(a: Place, b: Place, room: number): boolean {
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 1.5);
    for (let i = 0; i <= steps; i++) {
      const { x, z } = mix(a, b, i / Math.max(1, steps));
      if (this.roomAt({ x, z }) < room - 1.5 || this.clear(x, z) < room) return false;
    }
    return true;
  }

  private roomAt({ x, z }: Place): number {
    return this.room[this.row(z) * this.columns + this.column(x)] ?? 0;
  }

  private nearestOpen({ x, z }: Place): number {
    const [c, r] = [this.column(x), this.row(z)];
    let best = -1;
    let nearest = Infinity;
    for (let dr = -8; dr <= 8; dr++) {
      for (let dc = -8; dc <= 8; dc++) {
        const [nc, nr] = [c + dc, r + dr];
        if (nc < 0 || nr < 0 || nc >= this.columns || nr >= this.rows) continue;
        const cell = nr * this.columns + nc;
        const away = Math.hypot(this.xOf(nc) - x, this.zOf(nr) - z);
        if ((this.room[cell] ?? 0) >= TIGHT && away < nearest) [best, nearest] = [cell, away];
      }
    }
    return best;
  }

  private column(x: number): number {
    return Math.min(this.columns - 1, Math.max(0, Math.floor((x - this.left) / CELL)));
  }
  private row(z: number): number {
    return Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.top) / CELL)));
  }
  private xOf(column: number): number {
    return this.left + (column + 0.5) * CELL;
  }
  private zOf(row: number): number {
    return this.top + (row + 0.5) * CELL;
  }
}

function wallsOf(layout: CityLayout): Wall[] {
  const walls: Wall[] = layout.islands.map(({ rect, land }) => ({ ...rect, round: rect.maxX - rect.minX > land.maxX - land.minX || rect.minZ < land.minZ ? 7 : 3 }));
  for (const { position } of layout.piers) {
    walls.push({
      minX: position.x - PIER_WIDTH / 2,
      maxX: position.x + PIER_WIDTH / 2,
      minZ: position.z - PIER_LENGTH / 2 - 1,
      maxZ: position.z + PIER_LENGTH / 2,
      round: 0.3,
    });
  }
  for (const { a, b, axis, width } of layout.bridges) {
    const half = width / 2;
    const [open, shut] = openSpan(Math.abs(axis === 'x' ? b.x - a.x : b.z - a.z));
    for (const [t0, t1] of [[0, open], [shut, 1]] as const) {
      walls.push(
        axis === 'x'
          ? { minX: a.x + (b.x - a.x) * t0, maxX: a.x + (b.x - a.x) * t1, minZ: a.z - half, maxZ: a.z + half, round: 0.3 }
          : { minX: a.x - half, maxX: a.x + half, minZ: a.z + (b.z - a.z) * t0, maxZ: a.z + (b.z - a.z) * t1, round: 0.3 },
      );
    }
  }
  const rock = lighthouseOf(layout);
  walls.push({ minX: rock.x - 8, maxX: rock.x + 8, minZ: rock.z - 7, maxZ: rock.z + 7, round: 2 });
  return walls;
}

/** Signed distance to a rectangle with round corners. */
function outside({ minX, maxX, minZ, maxZ, round }: Wall, x: number, z: number): number {
  const dx = Math.abs(x - (minX + maxX) / 2) - (maxX - minX) / 2 + round;
  const dz = Math.abs(z - (minZ + maxZ) / 2) - (maxZ - minZ) / 2 + round;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - round;
}

const mix = (a: Place, b: Place, t: number): Place => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

function sample(line: readonly Place[]): Route {
  const points: Vec3[] = [];
  const distances: number[] = [];
  let length = 0;
  line.forEach((point, i) => {
    const before = line[i - 1];
    const step = before ? Math.hypot(point.x - before.x, point.z - before.z) : 0;
    if (before && step < 1e-6) return;
    length += step;
    points.push({ x: point.x, y: 0, z: point.z });
    distances.push(length);
  });
  return { points, distances, length };
}

/** Binary heap of cells. Ties go to the lower cell, so that a course never depends on the order of the search. */
class Heap {
  private readonly keys: number[] = [];
  private readonly cells: number[] = [];

  push(key: number, cell: number): void {
    let i = this.keys.push(key) - 1;
    this.cells.push(cell);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.cells[0];
    if (top === undefined) return -1;
    this.swap(0, this.keys.length - 1);
    this.keys.pop();
    this.cells.pop();
    for (let i = 0; ; ) {
      const left = 2 * i + 1;
      const child = left + 1 < this.keys.length && this.less(left + 1, left) ? left + 1 : left;
      if (child >= this.keys.length || !this.less(child, i)) return top;
      this.swap(i, child);
      i = child;
    }
  }

  private less(a: number, b: number): boolean {
    const [ka, kb] = [this.keys[a] ?? Infinity, this.keys[b] ?? Infinity];
    return ka < kb || (ka === kb && (this.cells[a] ?? 0) < (this.cells[b] ?? 0));
  }

  private swap(a: number, b: number): void {
    [this.keys[a], this.keys[b]] = [this.keys[b] as number, this.keys[a] as number];
    [this.cells[a], this.cells[b]] = [this.cells[b] as number, this.cells[a] as number];
  }
}
