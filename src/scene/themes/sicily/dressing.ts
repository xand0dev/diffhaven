import { createRandom, type Random } from '../../../domain/random.ts';
import type { Character, CityLayout, Parcel } from '../../../domain/types.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_Y } from '../../../layout/metrics.ts';
import { lighthouseOf } from '../../../layout/waterway.ts';
import type { Halo } from '../harbour/glow.ts';
import type { Spot } from '../harbour/lamps.ts';
import type { Placement } from '../harbour/props.ts';
import { bollard, buoy, ladder, lampPost, lifebuoy, lighthouse } from '../harbour/shapes.ts';
import type { Span } from '../harbour/strings.ts';
import { crossingsOf } from '../canals.ts';
import { sandHeight } from '../shores.ts';
import { LANDMARK_SHAPES, landmarkPlaces } from '../landmarks.ts';
import { DESIGNS, designOf, storeysOf } from './architecture.ts';
import { balconiesOf, lot } from './homes.ts';
import * as shapes from './shapes.ts';
import type { Ware } from './wares.ts';
import type { Side, Yard } from './yard.ts';

export const LAMP_HEIGHT = 4.4;

/** Everything that can stand around, from how far away it can be made out, and whether the water may forget it. */
const KINDS = {
  lamp: { make: () => lampPost(LAMP_HEIGHT), reach: 260 },
  bollard: { make: bollard, reach: 100, small: true },
  ladder: { make: () => ladder(2.4), reach: 100, small: true },
  lifebuoy: { make: lifebuoy, reach: 110, small: true },
  lighthouse: { make: lighthouse },
  buoy: { make: buoy },
  balcony: { make: shapes.balcony, reach: 230 },
  awning: { make: shapes.awning, reach: 260 },
  parasol: { make: shapes.parasol, reach: 210 },
  stall: { make: shapes.stall, reach: 200 },
  crates: { make: shapes.crates, reach: 90, small: true },
  vespa: { make: shapes.vespa, reach: 90, small: true },
  ape: { make: shapes.ape, reach: 130, small: true },
  gozzo: { make: shapes.gozzo, reach: 320 },
  garland: { make: shapes.garland, reach: 260 },
  sunbeds: { make: shapes.sunbeds, reach: 230 },
  nets: { make: shapes.nets, reach: 90, small: true },
  washing: { make: shapes.washing, reach: 220 },
  tiledBench: { make: shapes.tiledBench, reach: 110, small: true },
  fountain: { make: shapes.fountain, reach: 260, small: true },
  chimney: { make: shapes.chimney, reach: 300, small: true },
  cat: { make: shapes.cat, reach: 45, small: true },
  market: { make: LANDMARK_SHAPES.market },
  town: { make: LANDMARK_SHAPES.town },
  gardens: { make: LANDMARK_SHAPES.gardens },
  shipyard: { make: LANDMARK_SHAPES.shipyard },
  docks: { make: LANDMARK_SHAPES.docks },
  village: { make: LANDMARK_SHAPES.village },
} as const;
type Kind = keyof typeof KINDS;
type Put = (kind: Kind, place: Placement) => void;

export interface Furniture {
  readonly wares: readonly Ware[];
  /** Strings of bulbs, and the lamps that glow when the sun goes down. */
  readonly spans: readonly Span[];
  readonly halos: readonly Halo[];
}

const named = (name: string) => DESIGNS.find((design) => design.build.name === name);
const [HIPPED, TERRACED, STEPPED, VAULTED, CUBES] = ['hipped', 'terraced', 'stepped', 'vaulted', 'cubes'].map(named);

/** What people have carried out of their houses. Large things choose their places first. */
export function furnish(layout: CityLayout, yards: readonly Yard[], lamps: readonly Spot[]): Furniture {
  const random = createRandom(layout.seed ^ 0x2be1);
  const piles = new Map<Kind, Placement[]>();
  const put: Put = (kind, place) => {
    const known = piles.get(kind);
    if (known) known.push(place);
    else piles.set(kind, [place]);
  };
  const halos: Halo[] = [];
  const spans: Span[] = [];

  lamps.forEach((lamp, i) => {
    put('lamp', { ...lamp, y: QUAY_Y, tint: 0.2 });
    halos.push({ x: lamp.x, y: QUAY_Y + LAMP_HEIGHT, z: lamp.z, size: 3.2, strength: 0.6 });
    // Neighbours in the list stand on the same quay.
    const next = lamps[i + 1];
    if (!next || (lamp.x !== next.x && lamp.z !== next.z) || Math.hypot(next.x - lamp.x, next.z - lamp.z) > 24 || random() > 0.6) return;
    const y = QUAY_Y + LAMP_HEIGHT - 0.5;
    spans.push({ from: [lamp.x, y, lamp.z], to: [next.x, y, next.z], sag: 0.8 });
  });

  const landmarks = new Set(layout.landmarks.map(({ island }) => island));
  layout.islands.forEach((island, i) => {
    const yard = yards[i];
    if (!yard) return;
    squares(yard, landmarks, random, put);
    quays(yard, random, put);
    const parcels = island.parcels.flatMap((index) => layout.parcels[index] ?? []);
    for (const parcel of parcels) house(parcel, yard, random, put);
    between(parcels, random, put);
  });

  for (const { position: { x, z } } of layout.piers) {
    // One side of a pier is the berth of the visitor, the other belongs to the fishermen.
    put('gozzo', { x: x - PIER_WIDTH / 2 - 1.35, y: 0, z: z + 1.4, turn: random() * 0.08, tint: random(), float: 0.05 });
    put('gozzo', { x: x - PIER_WIDTH / 2 - 4.6, y: 0, z: z - PIER_LENGTH / 2 + 3.4, turn: Math.PI + 0.12, tint: random(), float: 0.045 });
    put('lifebuoy', { x: x + PIER_WIDTH / 2 - 0.4, y: QUAY_Y, z: z - PIER_LENGTH / 2 + 1.4, turn: -Math.PI / 2, tint: 0.3 });
    put('crates', { x: x - PIER_WIDTH / 2 + 0.7, y: QUAY_Y, z: z + 2.6, turn: Math.PI / 2 + 0.2, tint: random() });
  }

  for (const kind of new Set(layout.landmarks.map((landmark) => landmark.kind))) for (const place of landmarkPlaces(layout, kind)) put(kind, place);

  for (const { x, z, turn, wide } of crossingsOf(layout)) put('garland', { x, z, turn, y: QUAY_Y, tint: random(), scale: (wide + 1.2) / shapes.GARLAND });

  const light = lighthouseOf(layout);
  put('lighthouse', { ...light, y: 0, tint: 0.05 });
  halos.push({ ...light, y: 19.4, size: 26, strength: 1.2, beacon: 1 });
  const { bounds } = layout;
  for (let i = 0; i < 6; i++) {
    const at = { x: bounds.minX + ((bounds.maxX - bounds.minX) * (i + 0.5)) / 6, z: bounds.maxZ + 46 + (i % 2) * 22 };
    put('buoy', { ...at, y: 0.1, tint: i % 2 ? 0.3 : 0.42, turn: i, float: 0.16 });
  }
  return {
    wares: [...piles].map(([kind, places]) => ({ ...KINDS[kind], kind, places, shape: () => KINDS[kind].make().build() })),
    spans,
    halos,
  };
}

/** Where the rows of houses leave room: a fountain, a market, a place to sit. */
function squares(yard: Yard, landmarks: ReadonlySet<number>, random: Random, put: Put): void {
  const { character } = yard;
  for (const { minX, maxX, minZ, maxZ } of yard.squares) {
    const [cx, cz] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
    // Every pond has a fountain, unless a pavilion stands in it.
    if (!landmarks.has(yard.index)) {
      if (character === 'gardens') put('fountain', { x: cx, z: cz, y: QUAY_Y + 0.3, scale: 1.5, tint: 0.62 });
      else if ((character === 'town' || character === 'market') && yard.take(cx, cz, 2.4)) put('fountain', { x: cx, z: cz, y: QUAY_Y + 0.23, scale: 1.2, tint: 0.62 });
    }
    const [things, every, room] = SPREAD[character];
    if (every === 0) continue;
    for (let x = minX + 3; x < maxX - 2; x += every) for (let z = minZ + 3; z < maxZ - 2; z += every) {
      const kind = things[Math.floor(random() * things.length)];
      const [px, pz] = [x + (random() - 0.5) * 0.8, z + (random() - 0.5) * 0.8];
      if (!kind || random() < 0.16 || !yard.take(px, pz, room)) continue;
      const turn = kind === 'parasol' ? random() * 6 : Math.round(random() * 3) * (Math.PI / 2) + (random() - 0.5) * 0.2;
      put(kind, { x: px, z: pz, y: QUAY_Y + (kind === 'gozzo' ? 0.4 : 0.09), turn, tint: random() });
    }
  }
  const fountain = yard.widest(2.5);
  if (fountain) put('fountain', { ...fountain, y: QUAY_Y, tint: 0.62 });
  const market = yard.widest(1.75);
  if (market) put('stall', { ...market, y: QUAY_Y, turn: yard.towardsWay(market), tint: random() });
  const van = yard.widest(1.5);
  if (van) put('ape', { ...van, y: QUAY_Y, turn: yard.towardsWay(van) + (random() < 0.5 ? 0.35 : 2.6), tint: 0.62 + 0.36 * random() });
  for (let i = 0; i < 3; i++) {
    const seat = yard.widest(1.35);
    if (seat) put('parasol', { ...seat, y: QUAY_Y, turn: random() * 6, tint: random() });
  }
}

/** What a square is used for: things, metres from one to the next, and the room each needs. */
const SPREAD: Readonly<Record<Character, readonly [things: readonly Kind[], every: number, room: number]>> = {
  market: [['stall', 'stall', 'stall', 'parasol'], 4.6, 1.7], town: [['parasol', 'parasol', 'tiledBench'], 4.2, 1.2], gardens: [['tiledBench'], 0, 1],
  village: [['nets', 'parasol', 'gozzo'], 5.4, 1.4], shipyard: [['gozzo', 'crates', 'gozzo', 'nets'], 5.6, 1.5], docks: [['crates', 'crates', 'ape', 'nets'], 3.3, 1],
};

/** Sunshades in a row, and boats that the fishermen have pulled up on the sand. */
function beach({ length, beach: wide, turn, at }: Side, random: Random, put: Put): void {
  const bathing = random() < 0.65;
  for (let s = 9; s < length - 9; s += bathing ? 3.7 : 4.4) {
    const pick = random();
    const share = 0.2 + random() * 0.08;
    if (bathing ? pick < 0.2 : pick < 0.45) continue;
    const place = at(s, share * wide * 0.7);
    if (bathing && pick < 0.86) put('sunbeds', { ...place, y: sandHeight(share * 1.15) + 0.02, turn: turn + (random() - 0.5) * 0.24, tint: Math.floor(random() * 3) / 8 + 0.06 });
    else put('gozzo', { ...at(s, 0.34 * wide), y: sandHeight(0.55) + 0.36, turn: turn + (random() - 0.5) * 0.5, tint: random() });
  }
}

/** Along the edge: what boats need, boats that are being painted, and benches for those who watch. */
function quays(yard: Yard, random: Random, put: Put): void {
  for (const side of yard.sides()) {
    const { length, turn, at } = side;
    if (side.beach > 0) {
      beach(side, random, put);
      continue;
    }
    for (let s = 6; s < length - 5; s += 6.5) {
      const post = at(s, -0.8);
      if (yard.take(post.x, post.z, 0.3)) put('bollard', { ...post, y: QUAY_Y, tint: random() });
      const wall = at(s + 2.1, 0);
      if (random() < 0.14 && yard.open(wall, 0.6)) put('ladder', { ...wall, y: QUAY_Y, turn, tint: random() });
    }
    for (let s = 5 + random() * 4; s < length - 6; s += 4.6 + random() * 3) {
      const pick = random();
      const stand = at(s, -1.6);
      if (pick < 0.14) {
        // A boat on two beams, out of the water. It lies along the quay.
        const [bow, stern] = [at(s + 1.6, -1.75), at(s - 1.6, -1.75)];
        const middle = at(s, -1.75);
        if (yard.free(bow.x, bow.z, 1.05) && yard.free(stern.x, stern.z, 1.05) && yard.take(middle.x, middle.z, 1.05)) {
          yard.claim(bow.x, bow.z, 1.05);
          yard.claim(stern.x, stern.z, 1.05);
          put('gozzo', { ...middle, y: QUAY_Y + 0.34, turn: turn + Math.PI / 2, tint: random() });
        }
      } else if (pick < 0.36) {
        if (yard.take(stand.x, stand.z, 1.05)) put('tiledBench', { ...stand, y: QUAY_Y, turn, tint: random() });
      } else if (pick < 0.52) {
        if (yard.take(stand.x, stand.z, 0.95)) put('nets', { ...stand, y: QUAY_Y, turn: random() * 6, tint: random() });
      } else if (pick < 0.68) {
        if (yard.take(stand.x, stand.z, 0.75)) put('crates', { ...stand, y: QUAY_Y, turn: turn + random() * 0.6, tint: random() });
      } else if (pick < 0.74) {
        if (yard.take(stand.x, stand.z, 0.3)) put('lifebuoy', { ...at(s, -0.6), y: QUAY_Y, turn: turn + Math.PI, tint: 0.3 });
      } else if (pick < 0.86) {
        const place = at(s, -0.45 - random() * 0.8);
        if (yard.take(place.x, place.z, 0.2)) put('cat', { ...place, y: QUAY_Y, turn: turn + random() * 2 - 1, tint: random(), scale: 0.9 + random() * 0.25 });
      }
    }
  }
}

/** Balconies, awnings, tables before the door, and what is kept on a roof. */
function house(parcel: Parcel, yard: Yard, random: Random, put: Put): void {
  const { x, z, width, depth, height, facing, kind, seed } = parcel;
  const design = designOf(parcel);
  const turn = facing > 0 ? 0 : Math.PI;
  const at = (across: number, up: number, out: number) => ({ x: x + across * facing, y: QUAY_Y + up, z: z + out * facing, turn });
  const wall = depth * design.front;

  for (const balcony of balconiesOf(parcel).places) put('balcony', { ...at(balcony.x, balcony.y, balcony.z), tint: seed });
  if ((kind === 'tower' || kind === 'group') && lot(seed, 71) < 0.5) {
    for (const side of [-1, 1]) if (lot(seed, 72 + side) < 0.8) put('awning', { ...at(side * width * (kind === 'group' ? 0.375 : 0.285), 2.84, wall), tint: lot(seed, 75), scale: kind === 'group' ? 0.86 : 1 });
  }
  for (const side of [-1, 1]) {
    const pick = random();
    const [tx, tz] = [side * (width * 0.5 - 0.15), depth / 2 + 0.92];
    const place = at(tx, 0, tz);
    if (pick < 0.34) {
      if (yard.take(place.x, place.z, 0.8)) put('parasol', { ...place, turn: turn + random() * 0.5, tint: lot(seed, 75) });
    } else if (pick < 0.5) {
      const kerb = at(side * width * 0.5, 0, depth / 2 + 0.75);
      if (yard.take(kerb.x, kerb.z, 0.7)) put('vespa', { ...kerb, turn: turn + side * (Math.PI / 2) + 0.12, tint: random() });
    } else if (pick < 0.66) {
      const shop = at(side * width * 0.4, 0, wall + 0.5);
      if (yard.take(shop.x, shop.z, 0.5)) put('crates', { ...shop, tint: random() });
    }
  }
  if (random() < 0.3) {
    const step = at((random() < 0.5 ? -1 : 1) * (width * 0.13 + 1), 0, depth / 2 + 0.3);
    put('cat', { ...step, turn: turn + random() * 2 - 1, tint: random(), scale: 0.9 + random() * 0.25 });
  }

  if (design === HIPPED) put('chimney', { ...at(width * (seed < 0.5 ? 0.2 : -0.2), height - 1.42, -depth * 0.2), tint: seed });
  // A table on the roof, where the wind is.
  const { step } = storeysOf(parcel, design);
  const floor = design === TERRACED ? height - 2.86 : design === STEPPED || design === VAULTED ? step + 0.02 : design === CUBES ? height - 1 : null;
  if (floor === null) return;
  const [side, out] = design === TERRACED ? [0.2, 0.26] : design === STEPPED || design === VAULTED ? [seed < 0.5 ? -0.2 : 0.2, 0.22] : [0.2, 0.22];
  if (lot(seed, 81) < 0.72) put('parasol', { ...at(side * width, floor, out * depth), turn: random() * 6, tint: lot(seed, 83), scale: 0.92 });
}

/** From house to house, high above the heads. */
function between(parcels: readonly Parcel[], random: Random, put: Put): void {
  for (const a of parcels) {
    const b = parcels.find((other) => other !== a && other.facing === a.facing && Math.abs(other.z - a.z) < 1.5 && other.x > a.x && other.x - other.width / 2 - a.x - a.width / 2 < 4);
    if (!b || a.kind !== 'tower' || b.kind !== 'tower') continue;
    const [left, right] = [a.x + a.width * 0.44, b.x - b.width * 0.44];
    const top = Math.min(a.height, b.height) - 3.4;
    for (let y = 5.6; y < top; y += 3.1) {
      if (random() > 0.55) continue;
      put('washing', { x: (left + right) / 2, y: QUAY_Y + y, z: a.z + (random() - 0.35) * 2.4, turn: random() < 0.5 ? 0 : Math.PI, tint: random(), scale: (right - left) / 4.6 });
    }
  }
}
