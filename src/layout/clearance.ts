import type { CityLayout, Vec3 } from '../domain/types.ts';
import { BRIDGE_RISE, QUAY_Y } from './metrics.ts';

const CELL = 16;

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

  /** Level of the pavement or the bridge deck. */
  groundAt(x: number, z: number): number {
    for (const bridge of this.layout.bridges) {
      const along = bridge.axis === 'x' ? x : z;
      const across = bridge.axis === 'x' ? z : x;
      const [start, end, at] =
        bridge.axis === 'x' ? [bridge.a.x, bridge.b.x, bridge.a.z] : [bridge.a.z, bridge.b.z, bridge.a.x];
      if (Math.abs(across - at) <= bridge.width / 2 + 0.6 && along > start && along < end) {
        return QUAY_Y + bridgeRise((along - start) / (end - start));
      }
    }
    return QUAY_Y;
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

const footprint = (p: { x: number; z: number; width: number; depth: number }) => ({
  minX: p.x - p.width / 2,
  maxX: p.x + p.width / 2,
  minZ: p.z - p.depth / 2,
  maxZ: p.z + p.depth / 2,
});
