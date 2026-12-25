import type { Character } from '../domain/types.ts';

/** Room and height of what stands on the main square of a district, in metres. Every look builds its own version within them. */
export const LANDMARKS: Readonly<Record<Character, { readonly radius: number; readonly height: number }>> = {
  market: { radius: 3.4, height: 22 },
  town: { radius: 4.2, height: 9 },
  gardens: { radius: 7, height: 13 },
  shipyard: { radius: 9.5, height: 19 },
  docks: { radius: 6.5, height: 27 },
  village: { radius: 4, height: 15 },
};
