import { createRandom, unit } from '../../../domain/random.ts';
import type { Bridge, Character, CityLayout, Island, Parcel, Rect } from '../../../domain/types.ts';
import { bridgeRise } from '../../../layout/bridges.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_Y } from '../../../layout/metrics.ts';
import { lighthouseOf } from '../../../layout/waterway.ts';
import { crossingsOf } from '../canals.ts';
import { freeSpots, placeLamps, type Spot } from '../harbour/lamps.ts';
import { landmarkPlaces } from '../landmarks.ts';
import { beachesOf, hasBeach, sandAt, sandHeight } from '../shores.ts';
import type { Cube } from './cubes.ts';
import { landmarkCubes } from './voxels.ts';

/** Cubes that the buildings, and that the tiles of all islands, may use together. Large cities get larger cubes. */
const BUDGET = { buildings: 64_000, tiles: 30_000, trees: 1200 } as const;
const SMALLEST = 1.45;
/** Cubes stand apart by this share, so that the dark between them can be seen. */
const APART = 0.975;

/** Steel comes in five makes, one for each colour family of the other looks. */
interface Make {
  /** Sides of a cube as shares of the common edge: along the front, up, and back. */
  readonly sides: readonly [number, number, number];
  /** The darkest and the lightest steel. */
  readonly steel: readonly [number, number];
  /** Light of a cube from its place in the wall. */
  readonly pattern: (i: number, j: number, k: number, up: number) => number;
}
const MAKES: readonly Make[] = [
  // Plain cubes, every one a little different.
  { sides: [1, 1, 1], steel: [0.13, 0.42], pattern: () => 1 },
  // Thin plates of bright steel, one on the other.
  { sides: [1.7, 0.52, 1.5], steel: [0.34, 0.4], pattern: (_i, j) => (j % 4 === 3 ? 0.45 : 1) },
  // Black pillars.
  { sides: [0.74, 2.5, 0.9], steel: [0.05, 0.2], pattern: (i, _j, k) => ((i + k) % 2 ? 1.7 : 0.8) },
  // Long bricks that grow lighter on the way up.
  { sides: [1.9, 0.92, 1.2], steel: [0.16, 0.36], pattern: (_i, _j, _k, up) => 0.35 + 1.25 * up },
  // A chessboard.
  { sides: [1.12, 1.12, 1.12], steel: [0.2, 0.34], pattern: (i, j, k) => ((i + j + k) % 2 ? 1.55 : 0.4) },
];
const makeOf = (tone: number): Make => MAKES[tone % MAKES.length] ?? { sides: [1, 1, 1], steel: [0.13, 0.42], pattern: () => 1 };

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
  const [wide, tall, back] = makeOf(parcel.tone).sides;
  const [across, deep, high] = [count(parcel.width, edge * wide, 2), count(parcel.depth, edge * back, 2), count(parcel.height, edge * tall, 2)];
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
    for (const { width, depth, height, tone } of layout.parcels) {
      const [wide, tall, back] = makeOf(tone).sides;
      const [a, b, c] = [count(width, edge * wide, 2), count(depth, edge * back, 2), count(height, edge * tall, 2)];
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
    const { steel: [dark, more], pattern } = makeOf(parcel.tone);
    const own = dark + more * (parcel.height / tallest) ** 1.6;
    const marked = marks.has(parcel.index);
    for (const [i, j, k, top] of visible(stack)) {
      const chance = unit(`${i}.${j}.${k}`, parcel.index);
      cubes.push({
        x: parcel.x + (i + 0.5) * w - parcel.width / 2,
        y: QUAY_Y + (j + 0.5) * h,
        z: parcel.z + ((stack.deep - k - 0.5) * d - parcel.depth / 2) * parcel.facing,
        width: w * APART, height: h * APART, depth: d * APART,
        tone: own * pattern(i, j, k, (j + 0.5) / stack.high) * (0.72 + 0.56 * chance) + (top ? 0.06 : 0),
        red: marked && top && stack.column(i, k) === stack.high ? 1 : 0,
        flight: 26, parcel: parcel.index,
      });
    }
  }
  return cubes;
}

/** Tiles of a quarter: the darkest, how much lighter they may be, how uneven the ground is, and the light of a tile from its place. */
interface Paving {
  readonly tone: number;
  readonly more: number;
  readonly uneven: number;
  readonly pattern: (i: number, k: number) => number;
}
const PAVINGS: Readonly<Record<Character, Paving>> = {
  town: { tone: 0.12, more: 0.14, uneven: 0.16, pattern: () => 1 },
  market: { tone: 0.36, more: 0.12, uneven: 0.05, pattern: (i, k) => ((i + k) % 2 ? 1.45 : 0.6) },
  gardens: { tone: 0.03, more: 0.07, uneven: 0.3, pattern: (i, k) => ((i * 7 + k * 3) % 5 === 0 ? 1.7 : 1) },
  shipyard: { tone: 0.14, more: 0.05, uneven: 0.04, pattern: (i) => (i % 3 === 0 ? 1.8 : 0.9) },
  docks: { tone: 0.2, more: 0.04, uneven: 0.02, pattern: (i, k) => ((i >> 1) + (k >> 1)) % 2 ? 1.25 : 0.85 },
  village: { tone: 0.36, more: 0.3, uneven: 0.24, pattern: () => 1 },
};

const inside = ({ minX, maxX, minZ, maxZ }: Rect, x: number, z: number) => x > minX && x < maxX && z > minZ && z < maxZ;

/** Level ground of tiles, rings around the middle of a square, and beaches that go down into the water in steps. */
function addIsland(cubes: Cube[], island: Island, edge: number, random: () => number): void {
  const { land, squares, character } = island;
  const { tone, more, uneven, pattern } = PAVINGS[character];
  const [nx, nz] = [count(land.maxX - land.minX, edge, 2), count(land.maxZ - land.minZ, edge, 2)];
  const [w, d] = [(land.maxX - land.minX) / nx, (land.maxZ - land.minZ) / nz];
  const put = (i: number, k: number, top: number, light: number) => cubes.push({
    x: land.minX + (i + 0.5) * w, y: (top - 2.4) / 2, z: land.minZ + (k + 0.5) * d,
    width: w * 0.985, height: top + 2.4, depth: d * 0.985, tone: light, flight: -7,
  });
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const [x, z] = [land.minX + (i + 0.5) * w, land.minZ + (k + 0.5) * d];
      const square = squares.find((rect) => inside(rect, x, z));
      if (square) {
        const ring = Math.floor(Math.hypot(x - (square.minX + square.maxX) / 2, z - (square.minZ + square.maxZ) / 2) / edge);
        put(i, k, QUAY_Y + 0.03 - random() * 0.03, (ring % 2 ? 0.62 : 0.1) + random() * 0.05);
      } else put(i, k, QUAY_Y + 0.03 - random() ** 2 * uneven, (tone + random() * more) * pattern(i, k));
    }
  }
  if (!hasBeach(island)) return;
  const { north, east, south, west } = beachesOf(island);
  const reach = (metres: number, size: number) => Math.ceil((metres * 1.7) / size);
  for (let i = -reach(west, w); i < nx + reach(east, w); i++) {
    for (let k = -reach(north, d); k < nz + reach(south, d); k++) {
      if (i >= 0 && k >= 0 && i < nx && k < nz) continue;
      const [x, z] = [land.minX + (i + 0.5) * w, land.minZ + (k + 0.5) * d];
      const [nearX, nearZ] = [Math.min(land.maxX, Math.max(land.minX, x)), Math.min(land.maxZ, Math.max(land.minZ, z))];
      const sand = sandAt(island, nearX, nearZ);
      const share = Math.hypot(x - nearX, z - nearZ) / Math.max(sand, 0.01);
      if (sand < 0.2 || share > 1.5) continue;
      put(i, k, Math.max(-1.6, sandHeight(share) - random() * 0.12), 0.5 + random() * 0.22 - 0.2 * Math.min(1, share));
    }
  }
}

/** A tree is a post and a few dark cubes. */
function addTrees(cubes: Cube[], layout: CityLayout, random: () => number): void {
  const free = freeSpots(layout);
  const spots: (Spot & { readonly tall: number })[] = [];
  for (const { character, blocks, squares, index } of layout.islands) {
    if (character === 'docks' || character === 'shipyard') continue;
    const grove = character === 'gardens';
    const own = layout.landmarks.filter(({ island }) => island === index);
    const grow = (x: number, z: number) => {
      if (free({ x, z }, 1.2) && own.every((mark) => Math.hypot(mark.x - x, mark.z - z) > mark.radius + 2)) spots.push({ x, z, tall: (grove ? 3.4 : 2.4) + random() * (grove ? 2.6 : 1.4) });
    };
    for (const { minX, maxX, minZ, maxZ } of squares) for (let x = minX + 3; x < maxX - 2; x += grove ? 4.4 : 6.4) for (const z of [minZ + 2.4, maxZ - 2.4]) grow(x, z);
    for (const { garden } of blocks) if (garden) for (let x = garden.minX + 2.4; x < garden.maxX - 1; x += grove ? 4.2 : 7.5) grow(x, (garden.minZ + garden.maxZ) / 2);
  }
  const each = Math.max(1, spots.length / BUDGET.trees);
  for (let n = 0; n < spots.length; n += each) {
    const spot = spots[Math.floor(n)];
    if (!spot) continue;
    const { x, z, tall } = spot;
    cubes.push({ x, y: QUAY_Y + tall / 2, z, width: 0.26, height: tall, depth: 0.26, tone: 0.12, flight: -6 });
    for (let i = 0; i < 5; i++) {
      const [size, turn] = [1.5 - i * 0.16, i * 2.4 + tall * 9];
      const off = i === 0 ? 0 : 0.78;
      cubes.push({ x: x + Math.cos(turn) * off, y: QUAY_Y + tall + i * 0.42, z: z + Math.sin(turn) * off, width: size, height: size, depth: size, tone: 0.05 + random() * 0.09, flight: 18 });
    }
  }
}

/** A string of small lamps over a canal. */
function addCrossings(cubes: Cube[], layout: CityLayout): void {
  for (const { x, z, turn, wide } of crossingsOf(layout)) {
    const steps = Math.round(wide / 1.1);
    for (let i = 0; i <= steps; i++) {
      const along = (i / steps - 0.5) * wide;
      const [px, pz] = [x + Math.cos(turn) * along, z + Math.sin(turn) * along];
      const end = i === 0 || i === steps;
      if (end) cubes.push({ x: px, y: QUAY_Y + 3, z: pz, width: 0.2, height: 6, depth: 0.2, tone: 0.24, flight: 14 });
      const size = i % 2 ? 0.34 : 0.2;
      cubes.push({ x: px, y: QUAY_Y + 5.8 - 1.7 * (1 - ((2 * along) / wide) ** 2), z: pz, width: size, height: size, depth: size, tone: 0.4, white: i % 2 ? 0.9 : 0, flight: 18 });
    }
  }
}

/** Islands, bridges, piers, trees, lights, landmarks, the lighthouse and the far hills. */
export function groundCubes(layout: CityLayout): Cube[] {
  const random = createRandom(layout.seed);
  const cubes: Cube[] = [];
  let edge = 2.9;
  const total = () => layout.islands.reduce((sum, { land }) => sum + count(land.maxX - land.minX, edge, 2) * count(land.maxZ - land.minZ, edge, 2), 0);
  while (total() > BUDGET.tiles) edge *= 1.08;

  for (const island of layout.islands) addIsland(cubes, island, edge, random);
  addTrees(cubes, layout, random);
  addCrossings(cubes, layout);
  for (const kind of new Set(layout.landmarks.map((landmark) => landmark.kind))) {
    const shape = landmarkCubes(kind);
    for (const { x, y, z } of landmarkPlaces(layout, kind)) for (const cube of shape) cubes.push({ ...cube, x: cube.x + x, y: cube.y + y, z: cube.z + z });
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
