import type { Minute } from '../shared/time';
import { crossingMinutes } from './crossing';
import type { Sailing } from './timetable';
import { vesselNamed } from './vessels';

/**
 * Minutes a sailing usually slips.
 *
 * A late boat was late on the way in, so the length of the crossing matters
 * as much as the habits of the vessel.
 */
export function expectedDelay(sailing: Sailing): Minute {
  const { punctuality } = vesselNamed(sailing.vessel);
  const inbound = crossingMinutes(sailing.vessel, sailing.to, sailing.from);
  return Math.round(inbound * (1 - punctuality));
}
