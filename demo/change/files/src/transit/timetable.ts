import type { Minute } from '../shared/time';
import { parseClock } from '../shared/time';
import timetable from '../../data/timetable.json';
import type { Day } from './holiday';
import { isHoliday } from './holiday';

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

/** Before this the crew is still asleep on a holiday. */
const HOLIDAY_BEGINS: Minute = 9 * 60;

export function departuresFrom(pier: string, day: Day): readonly Sailing[] {
  const begins = isHoliday(day) ? HOLIDAY_BEGINS : 0;
  return sailings.filter((sailing) => sailing.from === pier && sailing.departs >= begins);
}
