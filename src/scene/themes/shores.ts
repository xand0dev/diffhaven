import type { Island } from '../../domain/types.ts';

/** Where a beach ends beside a quay it runs out over this many metres. */
const RUN_OUT = 11;

const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** Smooth noise around zero, about one bay every twenty metres. The same place always gives the same number. */
const bays = (x: number, z: number): number => Math.sin(x * 0.17 + z * 0.23) * 0.5 + Math.sin(x * 0.41 - z * 0.37 + 1.7) * 0.3 + Math.sin(x * 0.07 + z * 0.09 + 4.1) * 0.4;

/** Rows of a beach between the last stone and the ground of the sea: share of the way to the water, and height. */
export const SLOPE = [[-0.25, 1.3], [0.12, 1.16], [0.45, 0.62], [0.8, 0.2], [1.05, -0.06], [1.45, -0.6], [2.1, -1.9], [2.6, -3]] as const;

/** Height of the sand at a share of the way to the water. */
export function sandHeight(share: number): number {
  for (let i = 1; i < SLOPE.length; i++) {
    const [a, b] = [SLOPE[i - 1], SLOPE[i]];
    if (a && b && share <= b[0]) return a[1] + ((b[1] - a[1]) * (share - a[0])) / (b[0] - a[0]);
  }
  return -3;
}

/** Metres of beach on every side of an island. */
export function beachesOf({ rect, land }: Pick<Island, 'rect' | 'land'>): { readonly north: number; readonly east: number; readonly south: number; readonly west: number } {
  return { north: land.minZ - rect.minZ, east: rect.maxX - land.maxX, south: rect.maxZ - land.maxZ, west: land.minX - rect.minX };
}

export const hasBeach = ({ rect, land }: Pick<Island, 'rect' | 'land'>): boolean => rect.minX < land.minX || rect.maxX > land.maxX || rect.minZ < land.minZ || rect.maxZ > land.maxZ;

/**
 * Metres of dry sand before a place on the edge of the level ground, zero where there is a quay. The line of the water is not
 * straight, and next to a quay the beach runs out.
 */
export function sandAt(island: Pick<Island, 'rect' | 'land'>, x: number, z: number): number {
  const { land } = island;
  const { north, east, south, west } = beachesOf(island);
  const near = (away: number) => smooth(away / RUN_OUT);
  const [w, e, n, s] = [x - land.minX, land.maxX - x, z - land.minZ, land.maxZ - z];
  const least = Math.min(w, e, n, s);
  let wide = 0;
  // On a corner both sides count.
  if (w - least < 0.01) wide = Math.max(wide, west * (north ? 1 : near(n)) * (south ? 1 : near(s)));
  if (e - least < 0.01) wide = Math.max(wide, east * (north ? 1 : near(n)) * (south ? 1 : near(s)));
  if (n - least < 0.01) wide = Math.max(wide, north * (west ? 1 : near(w)) * (east ? 1 : near(e)));
  if (s - least < 0.01) wide = Math.max(wide, south * (west ? 1 : near(w)) * (east ? 1 : near(e)));
  return wide * (0.62 + 0.2 * bays(x, z));
}

/** Metres from a place on the water to the nearest dry ground of an island, below zero on it. The corners of quays are cut by `chamfer`. */
export function toShore(island: Pick<Island, 'rect' | 'land'>, x: number, z: number, chamfer: number): number {
  const { land } = island;
  const dx = Math.abs(x - (land.minX + land.maxX) / 2) - (land.maxX - land.minX) / 2;
  const dz = Math.abs(z - (land.minZ + land.maxZ) / 2) - (land.maxZ - land.minZ) / 2;
  // Off a corner it is as far as the corner, everywhere else as far as the nearer wall.
  const box = dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz);
  const away = Math.max(box, (dx + dz + chamfer) * Math.SQRT1_2);
  if (away <= 0 || away > 60 || !hasBeach(island)) return away;
  return away - sandAt(island, Math.min(land.maxX, Math.max(land.minX, x)), Math.min(land.maxZ, Math.max(land.minZ, z)));
}

export interface ShorePoint {
  readonly x: number;
  readonly z: number;
  /** Out over the water. */
  readonly outX: number;
  readonly outZ: number;
  readonly sand: number;
}

/** Points around the level ground, `step` metres apart, wherever there is a beach before them. Each list is one unbroken beach. */
export function shoreLines(island: Pick<Island, 'rect' | 'land'>, step: number): ShorePoint[][] {
  if (!hasBeach(island)) return [];
  const { land } = island;
  const around: ShorePoint[] = [];
  const corners: readonly (readonly [number, number])[] = [[land.minX, land.maxZ], [land.maxX, land.maxZ], [land.maxX, land.minZ], [land.minX, land.minZ]];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4] ?? [x, z];
    const length = Math.hypot(nx - x, nz - z);
    const count = Math.max(2, Math.round(length / step));
    const [outX, outZ] = [(z - nz) / length, (nx - x) / length];
    for (let k = 0; k <= count; k++) {
      const [px, pz] = [x + ((nx - x) * k) / count, z + ((nz - z) * k) / count];
      around.push({ x: px, z: pz, outX, outZ, sand: sandAt(island, px, pz) });
    }
    // A quarter turn around the next corner.
    for (let k = 1; k < 6; k++) {
      const angle = (k / 6) * (Math.PI / 2);
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      around.push({ x: nx, z: nz, outX: outX * c + outZ * s, outZ: outZ * c - outX * s, sand: sandAt(island, nx, nz) });
    }
  });
  const start = around.findIndex(({ sand }) => sand < 0.2);
  const ordered = start < 0 ? [...around, ...around.slice(0, 1)] : [...around.slice(start), ...around.slice(0, start)];
  const lines: ShorePoint[][] = [];
  let line: ShorePoint[] | null = null;
  for (const point of ordered) {
    if (point.sand < 0.2) line = null;
    else if (line) line.push(point);
    else lines.push((line = [point]));
  }
  return lines.filter(({ length }) => length > 1);
}
