import { createRandom, unit } from '../../../domain/random.ts';
import type { Bridge, CityLayout, Parcel } from '../../../domain/types.ts';
import { bridgeRise } from '../../../layout/clearance.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_Y } from '../../../layout/metrics.ts';
import { lighthouseOf } from '../../../layout/waterway.ts';
import { placeLamps } from '../harbour/lamps.ts';
import type { Cube } from './cubes.ts';

/** Cubes that the buildings, and that the tiles of all islands, may use together. Large cities get larger cubes. */
const BUDGET = { buildings: 42_000, tiles: 9_000 } as const;
const SMALLEST = 1.45;
/** Cubes stand apart by this share, so that the dark between them can be seen. */
const APART = 0.975;

/** Counts of cubes along each side of a building, and the height of each column. */
export interface Stack {
  readonly across: number;
  readonly deep: number;
  readonly high: number;
  readonly column: (i: number, k: number) => number;
}

const count = (length: number, edge: number, least: number) => Math.max(least, Math.round(length / edge));

/** The silhouette tells what is inside, the way the roofs of the harbour do. `k` counts from the front. */
export function stackOf(parcel: Parcel, edge: number): Stack {
  const [across, deep, high] = [count(parcel.width, edge, 2), count(parcel.depth, edge, 2), count(parcel.height, edge, 2)];
  const chance = (i: number, k: number) => unit(`${i}:${k}`, Math.floor(parcel.seed * 0xffff));
  const rim = (i: number, k: number) => Math.min(i, across - 1 - i, k, deep - 1 - k);
  const inmost = Math.floor((Math.min(across, deep) - 1) / 2);
  const shape = (i: number, k: number): number => {
    switch (parcel.kind) {
      // Steps on all sides, like a step pyramid on a tall foot.
      case 'library':
        return Math.ceil(high * (0.5 + (0.5 * (rim(i, k) + 1)) / (inmost + 1)));
      // Teeth of a comb.
      case 'workshop':
        return high - (i % 2 === 0 ? 0 : Math.max(1, Math.round(high * 0.18)));
      case 'warehouse':
        return high;
      // A row of small houses.
      case 'group':
        return high - (Math.floor(unit(`${Math.floor(i / 2)}`, Math.floor(parcel.seed * 0xffff)) * 3) % Math.max(1, high - 1));
      // A tower that crumbles upwards.
      case 'tower':
        return rim(i, k) >= inmost ? high : high - Math.floor(chance(i, k) * Math.min(4, high * 0.4) * (rim(i, k) === 0 ? 1 : 0.55) + 0.35);
    }
  };
  // The front stays whole as high as the door and the name over it.
  const door = Math.ceil((4.3 / parcel.height) * high);
  return { across, deep, high, column: (i, k) => Math.min(high, Math.max(k === 0 ? door : 1, shape(i, k))) };
}

/** Only cubes that can be seen; the inside of a building is empty. */
function* visible(stack: Stack): Generator<readonly [i: number, j: number, k: number, top: boolean]> {
  const { across, deep, column } = stack;
  const at = (i: number, k: number) => (i < 0 || k < 0 || i >= across || k >= deep ? 0 : column(i, k));
  for (let i = 0; i < across; i++) {
    for (let k = 0; k < deep; k++) {
      const own = at(i, k);
      const least = Math.min(at(i - 1, k), at(i + 1, k), at(i, k - 1), at(i, k + 1));
      for (let j = Math.min(least, own - 1); j < own; j++) yield [i, j, k, j === own - 1];
    }
  }
}

export function buildingCubes(layout: CityLayout, marks: ReadonlySet<number>): Cube[] {
  let edge = SMALLEST;
  const total = () => {
    let sum = 0;
    for (const { width, depth, height } of layout.parcels) {
      const [a, b, c] = [count(width, edge, 2), count(depth, edge, 2), count(height, edge, 2)];
      sum += 2 * (a + b - 2) * c + a * b;
    }
    return sum;
  };
  while (total() > BUDGET.buildings) edge *= 1.08;

  const tallest = Math.max(...layout.parcels.map(({ height }) => height), 1);
  const cubes: Cube[] = [];
  for (const parcel of layout.parcels) {
    const stack = stackOf(parcel, edge);
    const [w, h, d] = [parcel.width / stack.across, parcel.height / stack.high, parcel.depth / stack.deep];
    // The larger the file, the lighter the steel.
    const own = 0.13 + 0.42 * (parcel.height / tallest) ** 1.6;
    const marked = marks.has(parcel.index);
    for (const [i, j, k, top] of visible(stack)) {
      const chance = unit(`${i}.${j}.${k}`, parcel.index);
      cubes.push({
        x: parcel.x + (i + 0.5) * w - parcel.width / 2,
        y: QUAY_Y + (j + 0.5) * h,
        z: parcel.z + ((stack.deep - k - 0.5) * d - parcel.depth / 2) * parcel.facing,
        width: w * APART, height: h * APART, depth: d * APART,
        tone: own * (0.72 + 0.56 * chance) + (top ? 0.06 : 0),
        red: marked && top && stack.column(i, k) === stack.high ? 1 : 0,
        flight: 26, parcel: parcel.index,
      });
    }
  }
  return cubes;
}

/** Islands, bridges, piers, lights, the lighthouse and the far hills. */
export function groundCubes(layout: CityLayout): Cube[] {
  const random = createRandom(layout.seed);
  const cubes: Cube[] = [];
  let edge = 2.9;
  const total = () => layout.islands.reduce((sum, { rect }) => sum + count(rect.maxX - rect.minX, edge, 2) * count(rect.maxZ - rect.minZ, edge, 2), 0);
  while (total() > BUDGET.tiles) edge *= 1.08;

  for (const { rect } of layout.islands) {
    const [nx, nz] = [count(rect.maxX - rect.minX, edge, 2), count(rect.maxZ - rect.minZ, edge, 2)];
    const [w, d] = [(rect.maxX - rect.minX) / nx, (rect.maxZ - rect.minZ) / nz];
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const top = QUAY_Y + 0.03 - random() ** 2 * 0.16;
        cubes.push({
          x: rect.minX + (i + 0.5) * w, y: (top - 2.4) / 2, z: rect.minZ + (k + 0.5) * d,
          width: w * 0.985, height: top + 2.4, depth: d * 0.985, tone: 0.12 + random() * 0.14, flight: -7,
        });
      }
    }
  }
  for (const bridge of layout.bridges) addBridge(cubes, bridge, random);
  for (const { position: { x, z } } of layout.piers) {
    const rows = 8;
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < rows; k++) {
        const [w, d] = [PIER_WIDTH / 4, PIER_LENGTH / rows];
        cubes.push({
          x: x - PIER_WIDTH / 2 + (i + 0.5) * w, y: QUAY_Y - 0.3 - random() * 0.05, z: z - PIER_LENGTH / 2 + (k + 0.5) * d,
          width: w * 0.95, height: 0.6, depth: d * 0.95, tone: 0.16 + random() * 0.1, flight: -5,
        });
      }
    }
    for (const side of [-1, 1]) {
      for (const along of [-0.42, 0.42]) {
        const [px, pz] = [x + side * (PIER_WIDTH / 2 - 0.25), z + along * PIER_LENGTH];
        cubes.push({ x: px, y: 0, z: pz, width: 0.5, height: 3.8, depth: 0.5, tone: 0.2, flight: -5 });
        if (along > 0) cubes.push({ x: px, y: 2.05, z: pz, width: 0.34, height: 0.3, depth: 0.34, tone: 0.4, white: 0.9, flight: 12 });
      }
    }
  }
  for (const { x, z } of placeLamps(layout).slice(0, 1400)) {
    cubes.push({ x, y: QUAY_Y + 1.5, z, width: 0.13, height: 3, depth: 0.13, tone: 0.2, flight: 14 });
    cubes.push({ x, y: QUAY_Y + 3.2, z, width: 0.36, height: 0.36, depth: 0.36, tone: 0.5, white: 1, flight: 20 });
  }
  addLighthouse(cubes, lighthouseOf(layout), random);
  addHills(cubes, layout, random);
  return cubes;
}

function addBridge(cubes: Cube[], { a, b, axis, width }: Bridge, random: () => number): void {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(8, Math.round(length / 1.05));
  const along = (t: number, across: number) => ({
    x: axis === 'x' ? a.x + (b.x - a.x) * t : a.x + across,
    z: axis === 'x' ? a.z + across : a.z + (b.z - a.z) * t,
  });
  const box = (t: number, across: number, y: number, long: number, wide: number, high: number, look: Partial<Cube>) =>
    cubes.push({ ...along(t, across), y, width: axis === 'x' ? long : wide, depth: axis === 'x' ? wide : long, height: high, tone: 0.2, flight: 16, ...look });
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const top = QUAY_Y + bridgeRise(t);
    const long = (length / steps) * 0.96;
    for (const lane of [-1, 0, 1]) box(t, (lane * width) / 3, top - 0.26, long, (width / 3) * 0.96, 0.56, { tone: 0.14 + random() * 0.12 });
    if (i % 3 !== 1) continue;
    for (const side of [-1, 1]) {
      box(t, side * (width / 2 - 0.12), top + 0.36, 0.2, 0.2, 0.7, { tone: 0.3 });
      box(t, side * (width / 2 - 0.12), top + 0.76, 0.16, 0.16, 0.1, { tone: 0.5, white: 0.75 });
    }
  }
  for (const t of [0.33, 0.67]) {
    const top = QUAY_Y + bridgeRise(t) - 0.55;
    for (let y = -2.2; y < top; y += 1.1) box(t, 0, Math.min(y + 0.55, top - 0.55), 1.2, width * 0.8, 1.06, { tone: 0.12 + random() * 0.1 });
  }
}

function addLighthouse(cubes: Cube[], { x, z }: { x: number; z: number }, random: () => number): void {
  for (let i = -3; i <= 3; i++) {
    for (let k = -3; k <= 3; k++) {
      const far = Math.hypot(i, k);
      if (far > 3.5) continue;
      const top = 0.5 + Math.max(0, 3 - far) * 0.7 + random() * 0.8;
      cubes.push({ x: x + i * 2.1, y: (top - 2) / 2, z: z + k * 1.9, width: 2.02, height: top + 2, depth: 1.84, tone: 0.08 + random() * 0.1, flight: -8 });
    }
  }
  for (let j = 0; j < 8; j++) {
    const wide = 4.4 - j * 0.3;
    cubes.push({ x, y: 3.4 + j * 2.4, z, width: wide, height: 2.34, depth: wide, tone: j % 2 ? 0.55 : 0.2, flight: 30 });
  }
  cubes.push({ x, y: 22.6, z, width: 1.7, height: 1.7, depth: 1.7, tone: 0.5, red: 2.6, flight: 40 });
  cubes.push({ x, y: 23.9, z, width: 2.6, height: 0.5, depth: 2.6, tone: 0.2, flight: 44 });
}

/** Hills of large blocks around the water, only just lighter than the night. */
function addHills(cubes: Cube[], { bounds }: CityLayout, random: () => number): void {
  const [cx, cz] = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  for (const [ring, base] of [[0, 520], [1, 640], [2, 780]] as const) {
    const radius = reach + base;
    const edge = 46 + ring * 8;
    const steps = Math.floor((2 * Math.PI * radius) / edge);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * 2 * Math.PI;
      // Open water in front, high ground behind the city.
      const ground = 0.5 - 0.5 * Math.sin(angle);
      const wave = 0.5 + 0.28 * Math.sin(angle * 5 + ring) + 0.22 * Math.sin(angle * 13 + ring * 2.1);
      const height = (16 + 120 * ground ** 1.6 * wave * (1 + ring * 0.35)) * (0.8 + random() * 0.4);
      cubes.push({
        x: cx + Math.cos(angle) * radius, y: height / 2 - 4, z: cz + Math.sin(angle) * radius,
        width: edge * 0.98, height, depth: edge * 0.98, tone: 0.1 + random() * 0.08, flight: -height,
      });
    }
  }
}
