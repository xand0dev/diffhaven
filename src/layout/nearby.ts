import type { Rect } from '../domain/types.ts';

const CELL = 8;
const keyOf = (column: number, row: number): number => column * 0x10000 + row;

/** Finds what lies near a place without looking at everything. Each thing is found wherever the area reaches that was given for it. */
export class Nearby<T> {
  private readonly cells = new Map<number, T[]>();

  add(thing: T, { minX, maxX, minZ, maxZ }: Rect): void {
    for (let column = Math.floor(minX / CELL); column <= Math.floor(maxX / CELL); column++) {
      for (let row = Math.floor(minZ / CELL); row <= Math.floor(maxZ / CELL); row++) {
        const known = this.cells.get(keyOf(column, row));
        if (known) known.push(thing);
        else this.cells.set(keyOf(column, row), [thing]);
      }
    }
  }

  /** All things whose area holds this place, and some whose area only comes near it. */
  at(x: number, z: number): readonly T[] {
    return this.cells.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  }
}

/** An area with a margin around it. */
export const grown = ({ minX, maxX, minZ, maxZ }: Rect, by: number): Rect => ({ minX: minX - by, maxX: maxX + by, minZ: minZ - by, maxZ: maxZ + by });
