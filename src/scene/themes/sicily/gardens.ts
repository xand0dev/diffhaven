import { createRandom, type Random } from '../../../domain/random.ts';
import type { CityLayout, Parcel } from '../../../domain/types.ts';
import { PITCH, QUAY_Y } from '../../../layout/metrics.ts';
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

  for (const bed of layout.islands.flatMap(({ blocks }) => gardensOf(blocks))) {
    const [wide, middle] = [bed.maxX - bed.minX, (bed.minZ + bed.maxZ) / 2];
    const count = Math.max(2, Math.round(wide / 4.3));
    const tint = random() < 0.6 ? 0.2 : 0.8;
    for (let i = 0; i < count; i++) {
      const x = bed.minX + ((i + 0.5) / count) * wide;
      const ends = i === 0 || i === count - 1;
      if (ends && random() < 0.62) plant('cypress', x, middle, { y: QUAY_Y + 0.2, scale: 1.02 + random() * 0.34 });
      else if (random() < 0.16) plant('pine', x, middle, { y: QUAY_Y + 0.2, scale: 0.95 + random() * 0.2 });
      else plant('lemonTree', x, middle + (random() - 0.5) * 1.6, { y: QUAY_Y + 0.2, scale: 0.95 + random() * 0.35, tint: tint + random() * 0.15 });
      if (random() < 0.5) plant('oleander', x + 1.9, middle + (random() < 0.5 ? -1.4 : 1.4), { y: QUAY_Y + 0.2, scale: 0.7 + random() * 0.3 });
    }
  }

  layout.islands.forEach(({ rect, parcels }, i) => {
    const yard = yards[i];
    if (!yard) return;
    alongQuays(rect, yard, random, plant);
    for (const index of parcels) {
      const parcel = layout.parcels[index];
      if (parcel) aroundHouse(parcel, yard, random, plant);
    }
  });
  return [...beds].map(([kind, places]) => ({ grow: grow[kind], places, ...(REACH[kind] === undefined ? {} : { reach: REACH[kind] }) }));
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
  const row = (length: number, at: (s: number) => readonly [number, number], kinds: readonly (readonly [Kind, number])[], every: number) => {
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
  row(maxX - minX, (s) => [minX + s, maxZ - 2.6], [['palm', 0.62], ['oleander', 0.12]], 9.5);
  row(maxX - minX, (s) => [minX + s, minZ + 2.4], [['pine', 0.3], ['cypress', 0.22], ['oleander', 0.2]], 8.5);
  row(maxZ - minZ, (s) => [maxX - 2.5, minZ + s], [['olive', 0.3], ['oleander', 0.26], ['palm', 0.16]], 8.5);
  row(maxZ - minZ, (s) => [minX + 2.5, minZ + s], [['oleander', 0.28], ['pine', 0.2], ['olive', 0.22]], 8.5);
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
  const gap = PITCH / 2;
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
