import type { Minute } from '../shared/time';
import { formatClock, minutesUntil } from '../shared/time';
import { sailingsFrom } from '../transit';
import type { Column } from './format';
import { formatRow } from './format';

const COLUMNS: readonly Column[] = [
  { width: 5 },
  { width: 3, align: 'right' },
  { width: 14 },
  { width: 8 },
];

const ROWS = 4;

/** The next few departures from a pier, as the hall board shows them. */
export function departureRows(pier: string, now: Minute): readonly string[] {
  const upcoming = [...sailingsFrom(pier)].sort(
    (a, b) => minutesUntil(now, a.departs) - minutesUntil(now, b.departs),
  );
  return upcoming
    .slice(0, ROWS)
    .map((sailing) =>
      formatRow([formatClock(sailing.departs), sailing.line, sailing.to, sailing.vessel], COLUMNS),
    );
}
