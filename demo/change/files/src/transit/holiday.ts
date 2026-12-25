/** Day of the year, harbour calendar. The first of January is 1. */
export type Day = number;

const HOLIDAYS: ReadonlySet<Day> = new Set([1, 6, 121, 359, 360]);

export const isHoliday = (day: Day): boolean => HOLIDAYS.has(day);
