import { createRandom, type Random } from '../../../domain/random.ts';
import type { Character, CityLayout, Island, Parcel } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { Placement } from '../harbour/props.ts';
import { DESIGNS, designOf } from './architecture.ts';
import type { Bed } from './greenery.ts';
import { gardensOf } from './ground.ts';
import { balconiesOf, lot } from './homes.ts';
import * as grow from './plants.ts';
import type { Yard } from './yard.ts';

type Kind = 'pine' | 'cypress' | 'lemonTree' | 'olive' | 'oleander' | 'palm' | 'pricklyPear' | 'agave' | 'potted' | 'pottedLemon' | 'trailing' | 'arbour';
/** How far each can be made out; trees are part of the skyline and always stay. */
const REACH: Partial<Record<Kind, number>> = { pricklyPear: 170, agave: 120, potted: 95, pottedLemon: 140, trailing: 150, oleander: 260 };

const terraced = DESIGNS.findIndex((design) => design.build.name === 'terraced');

/** What grows where. Gardens lie behind the houses, palms and pines stand along the water, pots beside the doors. */
export function plantGardens(layout: CityLayout, yards: readonly Yard[]): Bed[] {
  const random = createRandom(layout.seed ^ 0x6a2d);
  const beds = new Map<Kind, Placement[]>();
  const plant = (kind: Kind, x: number, z: number, more: Partial<Placement> = {}) => {
    const place: Placement = { x, z, y: QUAY_Y, turn: random() * 6.28, scale: 0.85 + random() * 0.3, tint: random(), ...more };
    const known = beds.get(kind);
    if (known) known.push(place);
    else beds.set(kind, [place]);
  };

  for (const { character, blocks, tone } of layout.islands) for (const bed of gardensOf(blocks)) {
    const { tall, small, trees: usual } = GROVES[character];
    const trees = (character === 'town' ? TOWN_TREES[tone] : undefined) ?? usual;
    const [wide, middle] = [bed.maxX - bed.minX, (bed.minZ + bed.maxZ) / 2];
    const count = Math.max(2, Math.round(wide / 4.3));
    const tint = random() < 0.6 ? 0.2 : 0.8;
    for (let i = 0; i < count; i++) {
      const x = bed.minX + ((i + 0.5) / count) * wide;
      const ends = i === 0 || i === count - 1;
      const wide1 = bed.maxZ - bed.minZ > 9;
      if (ends && random() < 0.62) plant('cypress', x, middle, { y: QUAY_Y + 0.2, scale: 1.02 + random() * 0.34 });
      else if (random() < tall) plant('pine', x, middle, { y: QUAY_Y + 0.2, scale: 0.95 + random() * 0.2 });
      else for (const row of wide1 ? [-2.9, 2.9] : [0]) plant(tone === 1 && random() < 0.5 ? 'pricklyPear' : trees, x, middle + row + (random() - 0.5) * 1.6, { y: QUAY_Y + 0.2, scale: 0.95 + random() * 0.35, tint: tint + random() * 0.15 });
      if (random() < small) plant('oleander', x + 1.9, middle + (random() < 0.5 ? -1.4 : 1.4), { y: QUAY_Y + 0.2, scale: 0.7 + random() * 0.3 });
    }
  }

  layout.islands.forEach(({ land: rect, parcels }, i) => {
    const yard = yards[i];
    if (!yard) return;
    onSquares(layout, layout.islands[i], yard, random, plant);
    alongQuays(rect, yard, random, plant);
    for (const index of parcels) {
      const parcel = layout.parcels[index];
      if (parcel) aroundHouse(parcel, yard, random, plant);
    }
  });
  return [...beds].map(([kind, places]) => ({ grow: grow[kind], places, ...(REACH[kind] === undefined ? {} : { reach: REACH[kind] }) }));
}

/** What grows behind the houses: how often a pine and an oleander, and which trees stand in rows. */
const GROVES: Readonly<Record<Character, { readonly tall: number; readonly small: number; readonly trees: Kind }>> = {
  town: { tall: 0.08, small: 0.5, trees: 'lemonTree' }, market: { tall: 0.05, small: 0.4, trees: 'lemonTree' }, gardens: { tall: 0.34, small: 0.8, trees: 'lemonTree' },
  village: { tall: 0.05, small: 0.3, trees: 'olive' }, shipyard: { tall: 0.3, small: 0.2, trees: 'olive' }, docks: { tall: 0.2, small: 0.3, trees: 'olive' },
};

/** What stands along the four edges: which plant, and how often. South, north, then the two sides. */
type Row = readonly (readonly [Kind, number])[];
const TOWN_EDGES: readonly (readonly [south: Row, north: Row, sides: Row])[] = [
  [[['palm', 0.85]], [['palm', 0.4], ['oleander', 0.4]], [['palm', 0.5], ['lemonTree', 0.35]]],
  [[['olive', 0.3], ['pricklyPear', 0.25], ['oleander', 0.2]], [['pricklyPear', 0.4], ['olive', 0.3]], [['agave', 0.3], ['pricklyPear', 0.35]]],
  [[['lemonTree', 0.8]], [['lemonTree', 0.4], ['cypress', 0.4]], [['cypress', 0.8]]],
  [[['pine', 0.55], ['oleander', 0.2]], [['pine', 0.7]], [['pine', 0.45], ['agave', 0.2]]],
  [[['oleander', 0.5], ['lemonTree', 0.3]], [['oleander', 0.4], ['pine', 0.3]], [['oleander', 0.5], ['olive', 0.25]]],
];
const TOWN_TREES: readonly Kind[] = ['lemonTree', 'olive', 'lemonTree', 'pine', 'lemonTree'];

const EDGES: Readonly<Record<Character, readonly [south: Row, north: Row, sides: Row]>> = {
  town: [[['palm', 0.4], ['oleander', 0.2]], [['pine', 0.2], ['oleander', 0.3]], [['oleander', 0.4], ['lemonTree', 0.2]]],
  market: [[['palm', 0.85]], [['palm', 0.5], ['oleander', 0.2]], [['palm', 0.6], ['oleander', 0.2]]],
  gardens: [[['cypress', 0.45], ['pine', 0.35]], [['pine', 0.6], ['cypress', 0.2]], [['cypress', 0.5], ['oleander', 0.35]]],
  village: [[['olive', 0.25], ['pricklyPear', 0.2], ['oleander', 0.15]], [['olive', 0.3], ['pricklyPear', 0.3]], [['pricklyPear', 0.3], ['agave', 0.3]]],
  shipyard: [[['pine', 0.2]], [['pine', 0.45]], [['pine', 0.25], ['olive', 0.15]]],
  docks: [[['palm', 0.15]], [['pine', 0.25]], [['oleander', 0.2]]],
};

/** Trees around what stands in the middle of a square. */
function onSquares(layout: CityLayout, island: Island | undefined, yard: Yard, random: Random, plant: Plant): void {
  if (!island) return;
  for (const { minX, maxX, minZ, maxZ } of island.squares) {
    const [cx, cz, hx, hz] = [(minX + maxX) / 2, (minZ + maxZ) / 2, (maxX - minX) / 2, (maxZ - minZ) / 2];
    const marked = layout.landmarks.some(({ x, z }) => Math.abs(x - cx) < 1 && Math.abs(z - cz) < 1);
    const stand = (kind: Kind, x: number, z: number, room: number, scale = 1) => {
      if (yard.take(x, z, room)) plant(kind, x, z, { scale: scale * (0.92 + random() * 0.16) });
    };
    const around = (count: number, share: number, kinds: readonly Kind[], room: number, scale = 1) => {
      for (let i = 0; i < count; i++) {
        const a = ((i + 0.5) / count) * 2 * Math.PI;
        const kind = kinds[i % kinds.length];
        // On a rounded rectangle, so that a long square is filled as well.
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const r = share / Math.max(Math.abs(s), Math.abs(c)) ** 0.7;
        if (kind) stand(kind, cx + s * r * (hx - 1.5), cz + c * r * (hz - 1.5), room, scale);
      }
    };
    switch (island.character) {
      case 'market': around(12, 0.86, ['palm'], 0.6); break;
      case 'town': around(10, 0.84, yard.tone === 0 ? ['palm'] : yard.tone === 1 ? ['olive', 'pricklyPear'] : yard.tone === 3 ? ['pine', 'oleander'] : ['lemonTree', 'oleander'], 0.8); break;
      case 'gardens': around(20, 0.9, ['cypress', 'oleander', 'pine', 'oleander'], 0.8, 1.05); around(12, 0.66, ['palm', 'oleander', 'lemonTree'], 0.8); break;
      case 'village': around(7, 0.78, ['olive', 'pricklyPear', 'agave'], 0.7, 1.05); break;
      case 'shipyard': around(6, 0.94, ['pine'], 0.6); break;
      case 'docks': break;
    }
    if (!marked && (island.character === 'village' || island.character === 'shipyard')) stand('olive', cx, cz, 1.2, 1.5);
  }
}

type Plant = (kind: Kind, x: number, z: number, more?: Partial<Placement>) => void;

/** The edge of the island: a pine on its corners, palms towards the open sea, and what needs no water on the other sides. */
function alongQuays({ minX, maxX, minZ, maxZ }: CityLayout['bounds'], yard: Yard, random: Random, plant: Plant): void {
  for (const [x, z] of [[minX + 3.2, maxZ - 3.2], [maxX - 3.2, maxZ - 3.2], [minX + 3.2, minZ + 3.2], [maxX - 3.2, minZ + 3.2]] as const) {
    const pick = random();
    if (pick < 0.4 && yard.take(x, z, 0.5)) plant('pine', x, z, { scale: 0.86 + random() * 0.24 });
    else if (pick < 0.62 && yard.take(x, z, 0.6)) plant('olive', x, z, { scale: 0.95 + random() * 0.25 });
    else if (pick < 0.86 && yard.take(x, z, 0.7)) {
      plant('pricklyPear', x, z, { scale: 0.8 + random() * 0.3, tint: 0.9 });
      plant('agave', x + (x < (minX + maxX) / 2 ? 1.1 : -1.1), z, { scale: 0.7 + random() * 0.3 });
    }
  }
  const [south, north, sides] = (yard.character === 'town' ? TOWN_EDGES[yard.tone] : undefined) ?? EDGES[yard.character];
  const row = (length: number, at: (s: number) => readonly [number, number], kinds: Row, every: number) => {
    const count = Math.floor((length - 14) / every);
    const start = (length - (count - 1) * every) / 2;
    for (let i = 0; i < count; i++) {
      const [x, z] = at(start + i * every + (random() - 0.5) * 1.6);
      let pick = random();
      const found = kinds.find(([, share]) => (pick -= share) < 0);
      if (!found) continue;
      const room = found[0] === 'oleander' ? 0.75 : 0.4;
      if (yard.take(x, z, room)) plant(found[0], x, z);
    }
  };
  row(maxX - minX, (s) => [minX + s, maxZ - 2.6], south, yard.character === 'market' ? 7.5 : 9.5);
  row(maxX - minX, (s) => [minX + s, minZ + 2.4], north, 8.5);
  row(maxZ - minZ, (s) => [maxX - 2.5, minZ + s], sides, 8.5);
  row(maxZ - minZ, (s) => [minX + 2.5, minZ + s], sides, 8.5);
}

/** Pots beside the door, something green in the gap to the next house, flowers over the balconies. */
function aroundHouse(parcel: Parcel, yard: Yard, random: Random, plant: Plant): void {
  const { x, z, width, depth, height, facing, kind, seed } = parcel;
  const design = designOf(parcel);
  const turn = facing > 0 ? 0 : Math.PI;
  const at = (across: number, out: number) => [x + across * facing, z + out * facing] as const;
  const door = width * 0.13;

  const pots = random();
  for (const side of [-1, 1]) {
    const [px, pz] = at(side * (door + 0.42), depth * design.front + 0.42);
    if (pots < 0.3) plant('pottedLemon', px, pz, { scale: 0.86 + random() * 0.2, tint: 0.1 + 0.3 * random() });
    else if (pots < 0.72) plant('potted', px, pz, { scale: 0.9 + random() * 0.4 });
  }

  // The gap between this house and the next one.
  const gap = width / 2 + 1.7;
  for (const [out, chance] of [[depth * 0.3, 0.62], [-depth * 0.28, 0.45]] as const) {
    if (random() > chance) continue;
    const [gx, gz] = at(gap, out);
    const pick = random();
    if (pick < 0.3 && yard.take(gx, gz, 1.1)) plant('lemonTree', gx, gz, { scale: 0.8 + random() * 0.25 });
    else if (pick < 0.52 && yard.take(gx, gz, 0.9)) plant('cypress', gx, gz, { scale: 0.86 + random() * 0.4 });
    else if (pick < 0.8 && yard.take(gx, gz, 0.9)) plant('oleander', gx, gz);
    else if (yard.take(gx, gz, 0.8)) plant('pricklyPear', gx, gz, { scale: 0.75 + random() * 0.4, tint: 0.9 });
  }

  balconiesOf(parcel).places.forEach((balcony, i) => {
    if (lot(seed, 40 + i) > 0.7) return;
    const [bx, bz] = at(balcony.x, balcony.z + 0.86);
    plant('trailing', bx, bz, { y: QUAY_Y + balcony.y + 0.06, turn, scale: kind === 'group' ? 0.8 : 1 });
  });
  if (design === DESIGNS[terraced]) {
    const [vx, vz] = at(width * 0.21, -depth * 0.13);
    plant('arbour', vx, vz, { y: QUAY_Y + height - 0.36, turn, scale: 1 });
  }
}
