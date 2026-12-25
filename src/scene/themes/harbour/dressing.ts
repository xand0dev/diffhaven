import { Group, type BufferGeometry, type Object3D, type ShaderMaterial } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { Character, CityLayout, Island, Parcel } from '../../../domain/types.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_EDGE, QUAY_Y } from '../../../layout/metrics.ts';
import { lighthouseOf } from '../../../layout/waterway.ts';
import type { Sight } from '../flock.ts';
import { LANDMARK_SHAPES, landmarkPlaces } from '../landmarks.ts';
import { crossingsOf } from '../canals.ts';
import { beachesOf, sandHeight } from '../shores.ts';
import { createBeacon } from './beam.ts';
import { createHalos, createPools, type Halo } from './glow.ts';
import { freeSpots, type Spot } from './lamps.ts';
import { layer, type Layer } from './layer.ts';
import { Mold } from './mold.ts';
import { coarseWare, flockOf, type Placement } from './props.ts';
import {
  awning, balcony, bench, bicycle, bollard, buoy, cafe, cargo, chimneys, cutter, fender, ladder, lampPost, lifebuoy, lighthouse, mast, planter,
  skylight, STUFF, tank, tree, turned, vent, wallLamp,
} from './shapes.ts';
import { createFarShore } from './shore.ts';
import type { SharedUniforms } from './shading.ts';
import { createStrings, type Span } from './strings.ts';

const LAMP_HEIGHT = 4.6;
/** Leaves are shared out, so that a city of a thousand trees costs as much as one of sixty. */
const LEAVES = 30_000;

type Bin = Map<() => BufferGeometry, Placement[]>;

export interface Dressing {
  readonly layers: readonly Layer[];
  /** Things too small or too far from the water to be missed in its mirror. */
  readonly small: readonly Object3D[];
  /** The weakest devices do without everything that can only be made out from close by. */
  thin(thinned: boolean): void;
  /** Draws what is in view, finely up to `detail` metres. */
  choose(detail: number): void;
}

/** The small things that tell the eye how large a door is, and that somebody lives here. */
export function createDressing(
  layout: CityLayout,
  marks: ReadonlySet<number>,
  lamps: readonly Spot[],
  sight: Sight,
  material: ShaderMaterial,
  shared: SharedUniforms,
  pixels: { value: number },
): Dressing {
  const random = createRandom(layout.seed ^ 0x51f1);
  const free = freeSpots(layout);
  const halos: Halo[] = lamps.map((lamp) => ({ x: lamp.x, y: QUAY_Y + LAMP_HEIGHT, z: lamp.z, size: 3.4, strength: 0.62 }));
  const spans: Span[] = [];
  const sparks: (readonly [number, number, number])[] = [];
  const bin: Bin = new Map();
  const put = (shape: () => BufferGeometry, place: Placement) => {
    const known = bin.get(shape);
    if (known) known.push(place);
    else bin.set(shape, [place]);
  };

  for (const lamp of lamps) put(SHAPES.lamp, { ...lamp, y: QUAY_Y, tint: 0.2 });
  // Bulbs from lamp to lamp. Neighbours in the list stand on the same quay.
  lamps.forEach((lamp, i) => {
    const next = lamps[i + 1];
    if (!next || (lamp.x !== next.x && lamp.z !== next.z) || Math.hypot(next.x - lamp.x, next.z - lamp.z) > 24 || random() > 0.62) return;
    spans.push({ from: [lamp.x, QUAY_Y + LAMP_HEIGHT - 0.55, lamp.z], to: [next.x, QUAY_Y + LAMP_HEIGHT - 0.55, next.z], sag: 0.75 });
  });

  for (const island of layout.islands) furnishQuay(island, free, random, put);
  for (const parcel of layout.parcels) furnishBuilding(parcel, lamps, random, put, spans, halos);

  const trees: Placement[] = [];
  const grow = (x: number, z: number) => {
    trees.push({ x: x + random() * 2 - 1, y: QUAY_Y, z: z + random() * 2 - 1, turn: random() * 6, scale: 0.8 + random() * 0.6, tint: random() });
  };
  for (const { character, squares, index } of layout.islands) {
    // Rows of trees around a square, except where goods and hulls need the room.
    if (character === 'docks' || character === 'shipyard') continue;
    const marked = layout.landmarks.some(({ island }) => island === index);
    for (const { minX, maxX, minZ, maxZ } of squares) {
      for (let x = minX + 3; x < maxX - 2; x += character === 'gardens' ? 4.6 : 6.4) for (const z of [minZ + 2.5, maxZ - 2.5]) if (free({ x, z }, 1.4)) grow(x, z);
      if (character !== 'gardens') continue;
      for (let z = minZ + 7; z < maxZ - 6; z += 4.8) for (const x of [minX + 2.5, maxX - 2.5]) if (free({ x, z }, 1.4)) grow(x, z);
      if (!marked) put(SHAPES.planter, { x: (minX + maxX) / 2, y: QUAY_Y + 0.4, z: (minZ + maxZ) / 2, tint: 0.4 });
    }
  }
  for (const { blocks, character } of layout.islands) {
    for (const { garden } of blocks) {
      if (!garden) continue;
      const rows = garden.maxZ - garden.minZ > 9 ? [0.25, 0.75] : [0.5];
      for (const row of rows) for (let x = garden.minX + 2.6; x < garden.maxX - 1; x += character === 'gardens' ? 4.4 : 5.5) {
        const z = garden.minZ + (garden.maxZ - garden.minZ) * row;
        const place = { x: x + random() * 2 - 1, y: QUAY_Y, z: z + random() * 2 - 1, turn: random() * 6, scale: 0.8 + random() * 0.6, tint: random() };
        trees.push(place);
        if (random() < 0.4) wind(place, random, sparks);
      }
    }
  }
  const leaves = Math.round(Math.min(420, Math.max(70, LEAVES / Math.max(1, trees.length))));
  if (trees.length > 0) bin.set(() => tree(leaves).build(), trees);

  for (const pier of layout.piers) {
    const { x, z } = pier.position;
    put(SHAPES.shelter, { x: x - PIER_WIDTH / 2 + 0.9, y: QUAY_Y, z: z - 0.4, tint: 0.2 });
    halos.push({ x: x - PIER_WIDTH / 2 + 1, y: QUAY_Y + 2.4, z: z - 0.4, size: 4.6, strength: 0.5 });
    // The other side of the pier is the berth of the visitor.
    put(SHAPES.cutter, { x: x - PIER_WIDTH / 2 - 2.1, y: 0, z: z + 0.6, turn: random() * 0.1, tint: random(), float: 0.06 });
    put(SHAPES.lifebuoy, { x: x + PIER_WIDTH / 2 - 0.4, y: QUAY_Y, z: z - PIER_LENGTH / 2 + 1.4, turn: -Math.PI / 2, tint: 0.1 });
  }

  for (const kind of new Set(layout.landmarks.map((landmark) => landmark.kind))) {
    for (const place of landmarkPlaces(layout, kind)) {
      put(LANDMARKS[kind], place);
      halos.push({ x: place.x, y: place.y + (kind === 'town' ? 3.7 : 6), z: place.z + (kind === 'town' ? 0 : 3.4), size: kind === 'town' ? 9 : 5, strength: 0.6 });
    }
  }

  for (const { x, z, turn, wide } of crossingsOf(layout)) {
    const [dx, dz] = [(Math.cos(turn) * (wide + 1.2)) / 2, (Math.sin(turn) * (wide + 1.2)) / 2];
    for (const side of [-1, 1]) put(SHAPES.post, { x: x + dx * side, z: z + dz * side, y: QUAY_Y, tint: 0.2 });
    spans.push({ from: [x - dx, QUAY_Y + 5.7, z - dz], to: [x + dx, QUAY_Y + 5.7, z + dz], sag: 1 });
  }

  // The harbour light stands outside every island, on its own rock.
  const light = lighthouseOf(layout);
  put(SHAPES.lighthouse, { ...light, y: 0, tint: 0.1 });
  halos.push({ ...light, y: 19.4, size: 30, strength: 1.6, beacon: 1 });
  const { bounds } = layout;
  for (let i = 0; i < 6; i++) {
    const at = { x: bounds.minX + ((bounds.maxX - bounds.minX) * (i + 0.5)) / 6, z: bounds.maxZ + 46 + (i % 2) * 22 };
    put(SHAPES.buoy, { ...at, y: 0.1, tint: i % 2 ? 0.1 : 0.5, turn: i, float: 0.2 });
    halos.push({ ...at, y: 2.4, size: 5, strength: 0.7 });
  }

  for (const index of marks) {
    const parcel = layout.parcels[index];
    if (!parcel) continue;
    put(SHAPES.marker, { x: parcel.x, y: QUAY_Y + parcel.height, z: parcel.z });
    halos.push({ x: parcel.x, y: QUAY_Y + parcel.height + 2.2, z: parcel.z, size: 5, strength: 0.7 });
  }

  const pools = createPools(lamps, shared);
  const crowd = new Group();
  const props = [...bin].map(([shape, places]) => {
    const fine = shape();
    const flock = flockOf(sight, places, fine, coarseWare(fine), material, SMALL.has(shape) ? 130 : FINE.has(shape) ? 230 : undefined);
    crowd.add(...flock.meshes);
    return { shape, flock };
  });
  const strings = createStrings(spans, sparks, layout.seed, shared, pixels);
  return {
    layers: [
      createFarShore(layout, shared),
      pools,
      layer(crowd, ...props.map(({ flock }) => flock)),
      createBeacon(light, shared),
      strings,
      createHalos(halos, shared, pixels),
    ],
    small: [pools.object, ...props.filter(({ shape }) => SMALL.has(shape)).flatMap(({ flock }) => flock.meshes)],
    thin(thinned) {
      strings.object.visible = !thinned;
      for (const { shape, flock } of props) if (shape !== SHAPES.lamp && (SMALL.has(shape) || FINE.has(shape))) flock.omit(thinned);
    },
    choose: (detail) => props.forEach(({ flock }) => flock.update(detail)),
  };
}

/** One builder for each kind of object, so that all copies of it share a draw call. */
const SHAPES = {
  lamp: () => lampPost(LAMP_HEIGHT).build(),
  bollard: () => bollard().build(),
  bench: () => bench().build(),
  cargo: () => cargo().build(),
  bicycle: () => bicycle().build(),
  planter: () => planter().build(),
  lifebuoy: () => lifebuoy().build(),
  ladder: () => ladder(2.4).build(),
  fender: () => fender().build(),
  cafe: () => cafe().build(),
  awning: () => awning().build(),
  balcony: () => balcony().build(),
  wallLamp: () => wallLamp().build(),
  chimneys: () => chimneys().build(),
  tank: () => tank().build(),
  skylight: () => skylight().build(),
  mast: () => mast().build(),
  vent: () => vent().build(),
  cutter: () => cutter().build(),
  buoy: () => buoy().build(),
  lighthouse: () => lighthouse().build(),
  shelter,
  marker,
  skiff,
  post: () => turned(new Mold(), [0, 0], [[0, 0.13], [0.1, 0.13], [0.5, 0.06], [5.8, 0.04]], STUFF.metal, 7).build(),
} as const;

const built = (kind: Character) => () => LANDMARK_SHAPES[kind]().build();
const LANDMARKS: Readonly<Record<Character, () => BufferGeometry>> = {
  market: built('market'), town: built('town'), gardens: built('gardens'), shipyard: built('shipyard'), docks: built('docks'), village: built('village'),
};

const SMALL: ReadonlySet<() => BufferGeometry> = new Set([
  SHAPES.bollard, SHAPES.bench, SHAPES.cargo, SHAPES.bicycle, SHAPES.planter, SHAPES.lifebuoy, SHAPES.ladder, SHAPES.cafe, SHAPES.wallLamp, SHAPES.vent,
  SHAPES.mast,
]);
const FINE: ReadonlySet<() => BufferGeometry> = new Set([SHAPES.balcony, SHAPES.awning, SHAPES.fender, SHAPES.skylight, SHAPES.lamp, SHAPES.cutter, SHAPES.shelter]);

/** Along the edge: what boats need, what waits for a boat, and a place to sit and look at the water. */
function furnishQuay(island: Island, free: (spot: Spot, room?: number) => boolean, random: () => number, put: (shape: () => BufferGeometry, place: Placement) => void): void {
  const { land: rect } = island;
  const { north, east, south, west } = beachesOf(island);
  const sides = [
    { beach: south, length: rect.maxX - rect.minX, turn: 0, at: (s: number, out: number) => ({ x: rect.minX + s, z: rect.maxZ + out }) },
    { beach: north, length: rect.maxX - rect.minX, turn: Math.PI, at: (s: number, out: number) => ({ x: rect.minX + s, z: rect.minZ - out }) },
    { beach: east, length: rect.maxZ - rect.minZ, turn: Math.PI / 2, at: (s: number, out: number) => ({ x: rect.maxX + out, z: rect.minZ + s }) },
    { beach: west, length: rect.maxZ - rect.minZ, turn: -Math.PI / 2, at: (s: number, out: number) => ({ x: rect.minX - out, z: rect.minZ + s }) },
  ] as const;
  for (const { beach, length, turn, at } of sides) {
    if (beach > 0) {
      // Boats rest on the sand, and somebody has left a bench there.
      for (let s = 9; s < length - 9; s += 5.2) {
        const pick = random();
        if (pick < 0.3) put(SHAPES.bench, { ...at(s, -0.9), y: QUAY_Y, turn, tint: random() });
        else if (pick < 0.62) put(SHAPES.skiff, { ...at(s, beach * 0.3), y: sandHeight(0.48) + 0.3, turn: turn + (random() - 0.5) * 0.6, tint: random() });
      }
      continue;
    }
    for (let s = 6; s < length - 5; s += 6.5) {
      const post = at(s, -QUAY_EDGE * 0.34);
      if (free(post)) put(SHAPES.bollard, { ...post, y: QUAY_Y, tint: random() });
      const hang = at(s + 2.1, 0);
      if (!free(hang, 0.6)) continue;
      const pick = random();
      if (pick < 0.16) put(SHAPES.ladder, { ...hang, y: QUAY_Y, turn, tint: random() });
      else if (pick < 0.62) put(SHAPES.fender, { ...at(s + 2.1, 0.08), y: QUAY_Y, turn, tint: random() });
      const stand = at(s + 3.4, -1.15);
      if (!free(stand, 0.8)) continue;
      const what = random();
      if (what < 0.2) put(SHAPES.bench, { ...stand, y: QUAY_Y, turn, tint: random() });
      else if (what < 0.38) put(SHAPES.cargo, { ...stand, y: QUAY_Y, turn: turn + random() * 0.8 - 0.4, tint: random(), scale: 0.85 + random() * 0.25 });
      else if (what < 0.48) put(SHAPES.bicycle, { ...stand, y: QUAY_Y, turn: turn + 0.15 + random() * 0.3, tint: random() });
      else if (what < 0.56) put(SHAPES.lifebuoy, { ...at(s + 3.4, -0.5), y: QUAY_Y, turn: turn + Math.PI, tint: 0.1 });
    }
  }
}

/** Where the front wall stands, as a share of the depth. See `architecture.ts`. */
const FRONT = { tower: 0.446, library: 0.48, workshop: 0.47, warehouse: 0.46, group: 0.5 } as const;

function furnishBuilding(
  parcel: Parcel, lamps: readonly Spot[], random: () => number, put: (shape: () => BufferGeometry, place: Placement) => void, spans: Span[], halos: Halo[],
): void {
  const { x, z, width, depth, height, facing, kind, seed, rhythm } = parcel;
  const turn = facing > 0 ? 0 : Math.PI;
  /** From the plan of the building into the city. */
  const at = (across: number, up: number, out: number) => ({ x: x + across * facing, y: QUAY_Y + up, z: z + out * facing, turn });
  const wall = depth * FRONT[kind];
  const door = width * 0.13;

  for (const side of [-1, 1]) {
    const lamp = at(side * (door + 0.2), 2.45, wall);
    put(SHAPES.wallLamp, { ...lamp, tint: 0.2 });
    halos.push({ x: lamp.x, y: lamp.y, z: lamp.z + 0.26 * facing, size: 2.4, strength: 0.34 });
  }

  if (kind === 'tower' || kind === 'group') {
    const [from, to] = [door + 0.34, width * (kind === 'tower' ? 0.43 : 0.5) - 0.3];
    const shop = to - from;
    if (shop > 0.8 && random() < 0.55) {
      const tint = random();
      for (const side of [-1, 1]) put(SHAPES.awning, { ...at((side * (from + to)) / 2, 2.98, wall), scale: Math.min(1.15, (shop + 0.2) / 2.1), tint });
    }
    const pick = random();
    if (pick < 0.42) {
      for (const side of [-1, 1]) if (random() < 0.8) put(SHAPES.cafe, { ...at(side * (door + 1.5 + random() * 0.5), 0.09, depth / 2 + 1.35 + random() * 0.3), turn: random() * 3, tint: random() });
    } else if (pick < 0.85) {
      for (const side of [-1, 1]) put(SHAPES.planter, { ...at(side * (door + 1), 0.09, depth / 2 + 0.35), tint: random() });
    }
    // From the corner of the house over the street to the nearest lamp.
    const corner = at((random() < 0.5 ? -1 : 1) * width * 0.44, 4.3, wall + 0.1);
    const near = lamps.reduce<{ lamp: Spot | null; away: number }>((best, lamp) => {
      const away = Math.hypot(lamp.x - corner.x, lamp.z - corner.z);
      return (lamp.z - corner.z) * facing > 2 && away < best.away ? { lamp, away } : best;
    }, { lamp: null, away: 17 });
    if (near.lamp && random() < 0.7) spans.push({ from: [corner.x, corner.y, corner.z], to: [near.lamp.x, QUAY_Y + LAMP_HEIGHT - 0.55, near.lamp.z], sag: 0.6 });
  }

  const stepped = Math.floor(((seed * 13) % 1) * 2) === 1;
  if (kind === 'tower') {
    // Balconies hang under pairs of windows; the rhythm is the one in `facade.ts`.
    const cell = { x: 1 + 0.65 * rhythm, y: 2.9 + 0.6 * seed };
    const top = stepped ? height * 0.64 : height - 1.6;
    for (let storey = 0; 3.95 + (storey + 1) * cell.y < top; storey++) {
      for (const side of [-1, 1]) {
        const across = side * 1.5 * cell.x;
        if (Math.abs(across) + 1 > width * 0.42 || Math.abs(across) < 1.35 || random() > 0.3) continue;
        put(SHAPES.balcony, { ...at(across, 3.95 + (storey + 0.12) * cell.y, depth * 0.43), tint: random() });
      }
    }
  }
  const roof = kind === 'tower' && !stepped ? { y: height - 0.5, x: 0, z: 0, half: 0.34 }
    : kind === 'tower' ? { y: height - 0.35, x: -0.125, z: -0.07, half: 0.24 }
      : kind === 'library' ? { y: height - 0.35, x: 0, z: -0.12, half: 0.2 }
        : kind === 'group' ? { y: height, x: -0.26, z: -0.21, half: 0.13 } : null;
  if (!roof) return;
  const kinds = [SHAPES.chimneys, SHAPES.tank, SHAPES.skylight, SHAPES.vent, SHAPES.mast];
  const first = Math.floor(random() * kinds.length);
  const count = kind === 'group' ? 1 : 2;
  for (let i = 0; i < count; i++) {
    const shape = kinds[(first + i * 2) % kinds.length] ?? SHAPES.vent;
    const side = i === 0 ? -1 : 1;
    const place = at((roof.x + (count > 1 ? side * roof.half * 0.62 : 0)) * width, roof.y, (roof.z + (count > 1 ? side * roof.half * 0.5 : 0)) * depth);
    put(shape, { ...place, turn: turn + (random() < 0.5 ? 0 : Math.PI / 2), scale: Math.min(1, (roof.half * Math.min(width, depth)) / 1.5), tint: random() });
  }
}

/** A string of bulbs wound around a crown. */
function wind(place: Placement, random: () => number, sparks: (readonly [number, number, number])[]): void {
  const scale = place.scale ?? 1;
  const start = random() * 6;
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26;
    const [angle, r] = [start + i * 0.92, 1.5 * Math.sin(Math.PI * (0.16 + t * 0.74)) * scale];
    sparks.push([place.x + Math.cos(angle) * r, place.y + (2.15 + 2.9 * t) * scale, place.z + Math.sin(angle) * r]);
  }
}

/** A waiting place: a back wall, a bench, a roof and one lamp under it. */
function shelter(): BufferGeometry {
  const mold = new Mold()
    .box([-0.55, -0.49], [0.2, 2.5], [-2.1, 2.1], STUFF.wood)
    .box([-0.7, 1.15], [2.6, 2.7], [-2.4, 2.4], STUFF.metal)
    .soffit([-0.35, 0.8], 2.585, [-1.6, 1.6], STUFF.glow)
    .box([-0.42, 0.03], [0.42, 0.48], [-1.7, 1.7], STUFF.wood);
  for (const z of [-2.15, 0, 2.15]) mold.box([-0.58, -0.46], [0, 2.6], [z - 0.06, z + 0.06], STUFF.dark);
  for (const z of [-2.15, 2.15]) mold.box([0.9, 1], [0, 2.6], [z - 0.05, z + 0.05], STUFF.dark);
  for (const z of [-1.4, 1.4]) mold.box([-0.36, -0.04], [0, 0.42], [z - 0.04, z + 0.04], STUFF.metal);
  return mold.build();
}

/** An open boat of five metres, pulled up on the sand. Its bow is at +z. */
function skiff(): BufferGeometry {
  const mold = new Mold();
  const at = (t: number, v: number, side: number, thick = 0): readonly [number, number, number] => {
    const beam = 0.92 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)) ** 0.7;
    return [side * Math.max(0, beam * (1 - (1 - v) ** 2.2) ** 0.7 - thick), -0.28 + 0.78 * v + 0.3 * Math.max(0, t - 0.5) ** 1.6 * v * 2, -2.5 + 5 * t];
  };
  for (const side of [1, -1]) {
    for (const [thick, part] of [[0, STUFF.signal], [0.05, STUFF.wood]] as const) {
      mold.skin(Array.from({ length: 13 }, (_, i) => {
        const row = [0, 0.3, 0.7, 1].map((v) => at(i / 12, v, side, thick));
        return side > 0 === (thick === 0) ? row.reverse() : row;
      }), part);
    }
    mold.skin(Array.from({ length: 13 }, (_, i) => (side > 0 ? [at(i / 12, 1, side, -0.02), at(i / 12, 1, side, 0.07)] : [at(i / 12, 1, side, 0.07), at(i / 12, 1, side, -0.02)])), STUFF.paint);
  }
  for (const t of [0.3, 0.52, 0.74]) {
    const [x, , z] = at(t, 0.8, 1, 0.05);
    mold.box([-x, x], [0.3, 0.35], [z - 0.13, z + 0.13], STUFF.wood);
  }
  mold.box([-0.7, 0.7], [-0.2, 0.52], [-2.53, -2.46], STUFF.signal);
  return mold.build();
}

/** A paper-white lantern on the roof of a building that changed in the last commit. */
function marker(): BufferGeometry {
  const mold = new Mold().box([-0.05, 0.05], [0, 1.9], [-0.05, 0.05], STUFF.metal).box([-0.27, 0.27], [1.94, 2.46], [-0.27, 0.27], STUFF.lamp);
  mold.box([-0.32, 0.32], [2.46, 2.54], [-0.32, 0.32], STUFF.metal).box([-0.32, 0.32], [1.88, 1.94], [-0.32, 0.32], STUFF.metal);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) mold.box([x * 0.28 - 0.025, x * 0.28 + 0.025], [1.9, 2.5], [z * 0.28 - 0.025, z * 0.28 + 0.025], STUFF.metal);
  return mold.build();
}
