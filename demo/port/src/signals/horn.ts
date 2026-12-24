import { fogSignal } from './fog';

export interface Blast {
  readonly startsAt: number;
  readonly seconds: number;
}

/** One long blast every minute in haze. Two when the harbour is closed. */
export function hornPattern(visibility: number): readonly Blast[] {
  switch (fogSignal(visibility)) {
    case 'clear':
      return [];
    case 'haze':
      return [{ startsAt: 0, seconds: 5 }];
    case 'closed':
      return [
        { startsAt: 0, seconds: 5 },
        { startsAt: 9, seconds: 5 },
      ];
  }
}
