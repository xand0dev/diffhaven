import type { Minute } from '../shared/time';
import { parseClock } from '../shared/time';
import timetable from '../../data/timetable.json';

export interface Sailing {
  readonly line: string;
  readonly vessel: string;
  readonly from: string;
  readonly to: string;
  readonly departs: Minute;
}

/** Every sailing of the day, earliest first. */
export const sailings: readonly Sailing[] = timetable.sailings
  .map((row) => ({ ...row, departs: parseClock(row.departs) }))
  .sort((a, b) => a.departs - b.departs);

export function sailingsFrom(pier: string): readonly Sailing[] {
  return sailings.filter((sailing) => sailing.from === pier);
}
