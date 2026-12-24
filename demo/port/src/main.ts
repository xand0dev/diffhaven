import { departureRows } from './board/departures';
import { dispatch } from './harbor/dispatch';
import { tideAt } from './harbor/tide';
import type { Minute } from './shared/time';
import { formatClock } from './shared/time';
import { chartNotes } from './signals/beacons';
import { hornPattern } from './signals/horn';

export interface Morning {
  readonly now: Minute;
  readonly visibility: number;
}

/** Everything the night watch reads aloud when it hands over the harbour. */
export function openHarbour({ now, visibility }: Morning): readonly string[] {
  const pier = 'North Quay';
  const next = dispatch({ pier, size: 1 }, now, visibility);
  const horn = hornPattern(visibility).length;

  return [
    `${formatClock(now)} Water ${tideAt(now).toFixed(2)} m, visibility ${visibility} m.`,
    horn > 0 ? `Horn: ${horn} long, every minute.` : 'Horn silent.',
    ...chartNotes(),
    ...departureRows(pier, now),
    next.message,
  ];
}
