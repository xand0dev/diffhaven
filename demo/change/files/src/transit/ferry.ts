import type { Minute } from '../shared/time';
import { minutesUntil } from '../shared/time';
import { hasRoomFor } from './capacity';
import { expectedDelay } from './delay';
import type { Day } from './holiday';
import type { Sailing } from './timetable';
import { departuresFrom } from './timetable';

export interface Boarding {
  readonly sailing: Sailing;
  /** Minutes the passengers will stand on the pier. */
  readonly wait: Minute;
}

/** The gate closes shortly before the ropes come off. */
const GATE_CLOSES = 2;

/**
 * The first ferry that will actually take the party on board.
 *
 * A sailing counts only if the gate is still open and there is room, so a
 * large group may be sent to a later boat than a single passenger.
 */
export function nextFerry(pier: string, now: Minute, day: Day, party = 1): Boarding | null {
  const boardings = departuresFrom(pier, day)
    .filter((sailing) => hasRoomFor(sailing, party))
    .map((sailing) => ({
      sailing,
      wait: minutesUntil(now, sailing.departs + expectedDelay(sailing)),
    }))
    .filter((boarding) => boarding.wait >= GATE_CLOSES)
    .sort((a, b) => a.wait - b.wait);

  return boardings[0] ?? null;
}
