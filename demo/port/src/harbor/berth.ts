import berths from '../../data/berths.json';

const home: Readonly<Record<string, string>> = berths;

/** Visitors without a berth of their own lie at the guest wall. */
const GUEST_WALL = 'G1';

export function assignBerth(vessel: string): string {
  return home[vessel] ?? GUEST_WALL;
}
