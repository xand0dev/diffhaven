import type { Minute } from '../shared/time';
import { shortestRoute } from './route';
import { vesselNamed } from './vessels';

/** Casting off and coming alongside take the same time in any weather. */
const MANOEUVRES: Minute = 6;

export function crossingMinutes(vessel: string, from: string, to: string): Minute {
  const route = shortestRoute(from, to);
  if (!route) throw new Error(`There is no marked channel from ${from} to ${to}`);
  const hours = route.miles / vesselNamed(vessel).speedKnots;
  return MANOEUVRES + Math.ceil(hours * 60);
}
