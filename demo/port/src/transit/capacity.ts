import { clamp } from '../shared/round';
import type { Sailing } from './timetable';
import { vesselNamed } from './vessels';

/** Shipyard workers fill the early boats. By nine the deck is quiet again. */
const RUSH_BEGINS = 6 * 60;
const RUSH_ENDS = 9 * 60;

function bookedShare(departs: number): number {
  if (departs < RUSH_BEGINS || departs > RUSH_ENDS) return 0.35;
  const middle = (RUSH_BEGINS + RUSH_ENDS) / 2;
  const distance = Math.abs(departs - middle) / (middle - RUSH_BEGINS);
  return 0.92 - 0.4 * distance;
}

export function seatsLeft(sailing: Sailing): number {
  const { seats } = vesselNamed(sailing.vessel);
  return clamp(Math.floor(seats * (1 - bookedShare(sailing.departs))), 0, seats);
}

/** A party stays together. Nobody is asked to wave to half their family. */
export function hasRoomFor(sailing: Sailing, party: number): boolean {
  return party > 0 && seatsLeft(sailing) >= party;
}
