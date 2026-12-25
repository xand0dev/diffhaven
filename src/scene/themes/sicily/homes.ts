import type { Parcel } from '../../../domain/types.ts';
import { DESIGNS, designOf, GROUND_FLOOR, storeysOf } from './architecture.ts';

/** A balcony: metres from the axis of the house, metres above the street, and metres in front of its centre. */
export interface Balcony {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A number from 0 to 1 that belongs to a house and a question about it. */
export const lot = (seed: number, question: number): number => {
  const wave = Math.sin(seed * 127.1 + question * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
};

/** Which windows of a front have a balcony. The mask holds two bits for each storey, left and right, for the wall shader. */
export function balconiesOf(parcel: Parcel): { readonly mask: number; readonly places: readonly Balcony[] } {
  const design = designOf(parcel);
  const { count, high, step } = storeysOf(parcel, design);
  const { kind, seed, width, depth } = parcel;
  const places: Balcony[] = [];
  let mask = 0;
  if (kind !== 'tower' && kind !== 'group') return { mask, places };
  for (let storey = 0; storey < Math.min(count, 11); storey++) {
    const y = GROUND_FLOOR + storey * high;
    // Above the step the house stands back; there the windows open on a terrace, or on nothing.
    if (step > 0 && y > step - 1.2) break;
    for (const side of [0, 1]) {
      const wanted = kind === 'group' ? 0.55 : storey === 0 ? 0.88 : 0.42;
      if (lot(seed, storey * 2 + side + 1) > wanted) continue;
      // The narrow houses of a row differ in height.
      if (kind === 'group' && y + 2.8 > parcel.height - (side === 0 ? 1.75 : 2.4)) continue;
      mask += 2 ** (storey * 2 + side);
      places.push({ x: (side * 2 - 1) * width * (kind === 'group' ? 0.375 : 0.285), y, z: depth * (kind === 'group' && side === 1 ? 0.44 : design.front === 0.46 ? 0.46 : design.front) });
    }
  }
  return { mask, places };
}

export const designNumber = (parcel: Parcel): number => DESIGNS.indexOf(designOf(parcel));
