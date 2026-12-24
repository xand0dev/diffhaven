/** Minutes after midnight, harbour time. A timetable never needs a date. */
export type Minute = number;

export const MINUTES_PER_DAY = 24 * 60;

export function parseClock(text: string): Minute {
  const [hours = '0', minutes = '0'] = text.split(':');
  return (Number(hours) * 60 + Number(minutes)) % MINUTES_PER_DAY;
}

export function formatClock(minute: Minute): string {
  const wrapped = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(wrapped / 60);
  return `${String(hours).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

/** How long until `target`, going forward through midnight when needed. */
export function minutesUntil(now: Minute, target: Minute): Minute {
  return (target - now + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}
