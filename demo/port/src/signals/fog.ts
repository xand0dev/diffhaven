/** Metres. Below the first the horn sounds, below the second nothing sails. */
const HAZE = 2_000;
const CLOSED = 400;

export type FogSignal = 'clear' | 'haze' | 'closed';

export function fogSignal(visibility: number): FogSignal {
  if (visibility < CLOSED) return 'closed';
  return visibility < HAZE ? 'haze' : 'clear';
}

/** The harbour master may be braver than this function, but not on paper. */
export function isSafeToSail(visibility: number): boolean {
  return fogSignal(visibility) !== 'closed';
}
