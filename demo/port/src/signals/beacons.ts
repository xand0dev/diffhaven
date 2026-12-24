import type { Light } from './lighthouse';
import { beamAt, characteristic, harbourLight } from './lighthouse';

export interface Beacon {
  readonly name: string;
  readonly light: Light;
}

export const beacons: readonly Beacon[] = [
  { name: 'Harbour Light', light: harbourLight },
  { name: 'Outer Mole', light: { flashes: 1, period: 4 } },
  { name: 'Skerry North', light: { flashes: 3, period: 15 } },
];

/** Beacons that a boat could see at this very second. */
export function litNow(second: number): readonly string[] {
  return beacons.filter((beacon) => beamAt(second, beacon.light) > 0.2).map((beacon) => beacon.name);
}

export function chartNotes(): readonly string[] {
  return beacons.map((beacon) => `${beacon.name}: ${characteristic(beacon.light)}`);
}
