import type { Minute } from '../shared/time';
import { formatClock } from '../shared/time';
import { isSafeToSail } from '../signals/fog';
import { nextFerry } from '../transit/ferry';
import { assignBerth } from './berth';

export interface Party {
  readonly pier: string;
  readonly size: number;
}

export type Dispatch =
  | { readonly kind: 'board'; readonly berth: string; readonly message: string }
  | { readonly kind: 'wait'; readonly message: string };

/**
 * Decides what the voice on the pier says next.
 *
 * Someone arrives with a suitcase and a question. Fog comes first, then the
 * timetable, then the berth: nobody should walk to a boat that will not leave.
 */
export function dispatch(party: Party, now: Minute, visibility: number): Dispatch {
  if (!isSafeToSail(visibility)) {
    return { kind: 'wait', message: 'Fog on the water. Please stay in the hall.' };
  }

  const boarding = nextFerry(party.pier, now, party.size);
  if (!boarding) {
    return { kind: 'wait', message: 'No more sailings with room for your party today.' };
  }

  const { sailing, wait } = boarding;
  const berth = assignBerth(sailing.vessel);
  return {
    kind: 'board',
    berth,
    message: `Line ${sailing.line} to ${sailing.to}, berth ${berth}, ${formatClock(now + wait)}.`,
  };
}
