import type { Bridge, CityLayout, Vec3 } from '../domain/types.ts';
import { BRIDGE_RISE, PIER_LENGTH, PIER_WIDTH, QUAY_Y } from './metrics.ts';
import { lighthouseOf } from './waterway.ts';

const CELL = 16;

export interface NearBridge {
  readonly axis: 'x' | 'z';
  readonly length: number;
  readonly t: number;
  readonly away: number;
}

/** Answers questions about heights and lines of sight from the plan alone, whatever the city looks like. */
export class Clearance {
  private readonly layout: CityLayout;
  private readonly cells = new Map<string, number[]>();

  constructor(layout: CityLayout) {
    this.layout = layout;
    for (const parcel of layout.parcels) {
      const { minX, maxX, minZ, maxZ } = footprint(parcel);
      for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
        for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
          const key = `${cx}:${cz}`;
          const list = this.cells.get(key);
          if (list) list.push(parcel.index);
          else this.cells.set(key, [parcel.index]);
        }
      }
    }
  }

  /** Highest roof within `margin` of a point, or 0 where nothing stands. */
  roofAt(x: number, z: number, margin = 0): number {
    let top = 0;
    for (let cx = Math.floor((x - margin) / CELL); cx <= Math.floor((x + margin) / CELL); cx++) {
      for (let cz = Math.floor((z - margin) / CELL); cz <= Math.floor((z + margin) / CELL); cz++) {
        for (const index of this.cells.get(`${cx}:${cz}`) ?? []) {
          const parcel = this.layout.parcels[index];
          if (!parcel) continue;
          const inside =
            Math.abs(x - parcel.x) < parcel.width / 2 + margin && Math.abs(z - parcel.z) < parcel.depth / 2 + margin;
          if (inside) top = Math.max(top, QUAY_Y + parcel.height);
        }
      }
    }
    return top;
  }

  /** Whether a place is within `margin` of the strip of a pier across from the berth, where a shelter or cargo stands. */
  shelterAt(x: number, z: number, margin: number): boolean {
    return this.layout.piers.some(({ position: p }) => Math.abs(x - (p.x - PIER_WIDTH / 2 + 0.9)) < 1 + margin && Math.abs(z - (p.z - 0.4)) < 2 + margin);
  }

  /** Level of the pavement or the bridge deck. */
  groundAt(x: number, z: number): number {
    for (const bridge of this.layout.bridges) {
      const along = bridge.axis === 'x' ? x : z;
      const across = bridge.axis === 'x' ? z : x;
      const { start, end, at } = lineOf(bridge);
      if (Math.abs(across - at) <= bridge.width / 2 + 0.6 && along > start && along < end) {
        return QUAY_Y + bridgeRise((along - start) / (end - start));
      }
    }
    return QUAY_Y;
  }

  /** Metres of open water to the nearest quay, pier or rock; below zero on land. Bridges do not count. */
  shoreAt(x: number, z: number): number {
    let least = Infinity;
    const near = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      const [dx, dz] = [Math.max(minX - x, x - maxX), Math.max(minZ - z, z - maxZ)];
      least = Math.min(least, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0));
    };
    for (const { rect } of this.layout.islands) near(rect.minX, rect.maxX, rect.minZ, rect.maxZ);
    for (const { position: p } of this.layout.piers) near(p.x - PIER_WIDTH / 2, p.x + PIER_WIDTH / 2, p.z - PIER_LENGTH / 2, p.z + PIER_LENGTH / 2);
    const rock = lighthouseOf(this.layout);
    near(rock.x - 8, rock.x + 8, rock.z - 7, rock.z + 7);
    return least;
  }

  /** The bridge within `margin` of a place, with where along it the place is and how far from its deck. */
  bridgeAt(x: number, z: number, margin: number): NearBridge | null {
    let nearest: NearBridge | null = null;
    for (const bridge of this.layout.bridges) {
      const { start, end, at } = lineOf(bridge);
      const [along, across] = bridge.axis === 'x' ? [x, z] : [z, x];
      const aside = Math.max(0, Math.abs(across - at) - bridge.width / 2);
      const away = Math.hypot(aside, Math.max(0, start - along, along - end));
      if (away <= margin && away < (nearest?.away ?? Infinity)) nearest = { axis: bridge.axis, length: end - start, t: Math.min(1, Math.max(0, (along - start) / (end - start))), away };
    }
    return nearest;
  }

  /** The first building hit by a ray, or `null`. `direction` need not be normalised. */
  pick(origin: Vec3, direction: Vec3): number | null {
    let nearest = Infinity;
    let hit: number | null = null;
    for (const parcel of this.layout.parcels) {
      const box = footprint(parcel);
      let enter = 0;
      let leave = nearest;
      const slabs = [
        [origin.x, direction.x, box.minX, box.maxX],
        [origin.y, direction.y, QUAY_Y, QUAY_Y + parcel.height],
        [origin.z, direction.z, box.minZ, box.maxZ],
      ] as const;
      for (const [from, step, low, high] of slabs) {
        if (Math.abs(step) < 1e-9) {
          if (from < low || from > high) leave = -1;
          continue;
        }
        const t1 = (low - from) / step;
        const t2 = (high - from) / step;
        enter = Math.max(enter, Math.min(t1, t2));
        leave = Math.min(leave, Math.max(t1, t2));
      }
      if (enter <= leave && enter < nearest) {
        nearest = enter;
        hit = parcel.index;
      }
    }
    return hit;
  }
}

/** A shallow arch that meets both quays without a kink. */
export const bridgeRise = (t: number): number => BRIDGE_RISE * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 1.5;

/** Shares of a bridge at which its pillars stand. */
export const PILLARS = [0.33, 0.67] as const;

/** How far the masonry of an arch hangs below the deck: deep over a pillar, slender in the middle of a span. */
export const haunch = (t: number): number => {
  const near = Math.min(...PILLARS.map((pillar) => Math.abs(t - pillar)));
  return 0.42 + 1.15 * Math.max(0, 1 - near / 0.12) ** 2;
};

const lineOf = ({ a, b, axis }: Bridge) =>
  axis === 'x' ? { start: a.x, end: b.x, at: a.z } : { start: a.z, end: b.z, at: a.x };

const footprint = (p: { x: number; z: number; width: number; depth: number }) => ({
  minX: p.x - p.width / 2,
  maxX: p.x + p.width / 2,
  minZ: p.z - p.depth / 2,
  maxZ: p.z + p.depth / 2,
});
