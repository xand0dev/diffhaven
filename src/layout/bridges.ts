import { BRIDGE_RISE } from './metrics.ts';

/** Bridges shorter than this cross a canal in one arch. */
const SINGLE = 26;

/** Shares of a bridge at which its pillars stand. */
export const pillarsOf = (length: number): readonly number[] => (length < SINGLE ? [] : [0.33, 0.67]);

/** An arch that meets both quays without a kink. */
export const bridgeRise = (t: number): number => BRIDGE_RISE * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 1.5;

/** How far the masonry of an arch hangs below the deck: deep over a pillar or a quay, slender in the middle of a span. */
export const haunch = (t: number, length: number): number => {
  const near = Math.min(...(length < SINGLE ? [0, 1] : pillarsOf(length)).map((support) => Math.abs(t - support)));
  return 0.42 + 1.15 * Math.max(0, 1 - near / 0.12) ** 2;
};

/** Boats pass between these shares of the length: between two pillars, or where the single arch of a short bridge is high enough. */
export const openSpan = (length: number): readonly [number, number] => (length < SINGLE ? [0.17, 0.83] : [0.36, 0.64]);
