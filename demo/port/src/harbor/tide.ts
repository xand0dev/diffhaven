import type { Minute } from '../shared/time';
import { roundTo } from '../shared/round';

/** Twelve hours and twenty-five minutes from one high water to the next. */
const TIDE_CYCLE: Minute = 745;
const HIGH_WATER: Minute = 192;
const MEAN_LEVEL = 3.1;
const HALF_RANGE = 0.9;

/** Water under the quay wall, in metres. */
export function tideAt(minute: Minute): number {
  const angle = ((minute - HIGH_WATER) / TIDE_CYCLE) * 2 * Math.PI;
  return roundTo(MEAN_LEVEL + HALF_RANGE * Math.cos(angle), 2);
}

/** Half a metre stays under the keel, whatever the captain says. */
const UNDER_KEEL = 0.5;

export function hasDepthFor(draught: number, minute: Minute): boolean {
  return tideAt(minute) - draught >= UNDER_KEEL;
}
