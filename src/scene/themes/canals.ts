import type { CityLayout } from '../../domain/types.ts';
import { CANAL } from '../../layout/metrics.ts';
import { beachesOf } from './shores.ts';

/** A place where something hangs across a canal. Its line runs along x before it is turned. */
export interface Crossing {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  /** Metres from quay to quay. */
  readonly wide: number;
}

const EVERY = 19;
/** Metres that are left free on both sides of a bridge and at the mouths of a canal. */
const CLEAR = 9;

/** Places over the narrow canals between the quarters of a district, from one wall to the other. */
export function crossingsOf({ islands, bridges, piers }: CityLayout): Crossing[] {
  const found: Crossing[] = [];
  const free = (x: number, z: number) =>
    bridges.every(({ a, b }) => Math.hypot(x - (a.x + b.x) / 2, z - (a.z + b.z) / 2) > CLEAR) && piers.every(({ position }) => Math.abs(position.x - x) > CLEAR || Math.abs(position.z - z) > 14);
  for (const a of islands) {
    for (const b of islands) {
      if (a === b || a.district !== b.district) continue;
      const [p, q] = [a.land, b.land];
      // `b` lies east of `a`, or south of it.
      for (const [axis, start, end, from, to, bare] of [
        ['x', p.maxX, q.minX, Math.max(p.minZ, q.minZ), Math.min(p.maxZ, q.maxZ), beachesOf(a).east + beachesOf(b).west === 0],
        ['z', p.maxZ, q.minZ, Math.max(p.minX, q.minX), Math.min(p.maxX, q.maxX), beachesOf(a).south + beachesOf(b).north === 0],
      ] as const) {
        const wide = end - start;
        if (!bare || wide <= 0 || wide > CANAL + 1 || to - from < 2 * CLEAR + 4) continue;
        const count = Math.max(1, Math.floor((to - from - 2 * CLEAR) / EVERY));
        for (let i = 0; i < count; i++) {
          const along = from + ((i + 0.5) / count) * (to - from);
          const middle = (start + end) / 2;
          const [x, z] = axis === 'x' ? [middle, along] : [along, middle];
          if (free(x, z)) found.push({ x, z, turn: axis === 'x' ? 0 : Math.PI / 2, wide });
        }
      }
    }
  }
  return found;
}
