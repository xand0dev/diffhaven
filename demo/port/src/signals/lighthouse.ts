import { clamp } from '../shared/round';

export interface Light {
  readonly flashes: number;
  readonly period: number;
}

/** Two flashes and a long dark. Sailors count it without thinking. */
export const harbourLight: Light = { flashes: 2, period: 10 };

const FLASH = 0.8;
const PAUSE = 1.6;

/** Brightness of the lamp from 0 to 1 at a given second. */
export function beamAt(second: number, light: Light = harbourLight): number {
  const time = second % light.period;
  for (let flash = 0; flash < light.flashes; flash++) {
    const centre = FLASH / 2 + flash * (FLASH + PAUSE);
    const distance = Math.abs(time - centre) / (FLASH / 2);
    if (distance < 1) return clamp(1 - distance ** 2, 0, 1);
  }
  return 0;
}

/** The way a chart writes it, for example `Fl(2) W 10s`. */
export function characteristic(light: Light): string {
  return `Fl(${light.flashes}) W ${light.period}s`;
}
