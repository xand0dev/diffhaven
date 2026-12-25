import type { Mood } from '../types.ts';
import { declared, Hour, type Hours, type Light, type Weather } from '../weather.ts';

/** One hour of the south. The first fields have the names of the northern ones, because sea, wake and mirror ask for them. */
interface Southern extends Weather {
  readonly zenith: Light;
  readonly middle: Light;
  readonly low: Light;
  /** The brighter side of the horizon. */
  readonly horizon: Light;
  /** Light of the open sky, and what pale ground without sun throws back. */
  readonly above: Light;
  readonly below: Light;
  /** The sun. */
  readonly light: Light;
  /** What sunlit stone throws on walls and under eaves. */
  readonly bounce: Light;
  /** The colour that light takes on in shallow water, and what is left of it in the deep. */
  readonly shallow: Light;
  readonly deep: Light;
  readonly cloud: Light;
  readonly moon: number;
  readonly stars: number;
  readonly aurora: number;
  readonly clouds: number;
  readonly lamps: number;
  readonly mist: number;
  readonly wind: number;
  readonly rain: number;
  /** Strength of the rainbow. */
  readonly bow: number;
}

/** Where the sun stands: a direction on the plan and its height in degrees. The open sea lies towards +z, the volcano towards -z. */
const sun = (x: number, z: number, degrees: number): readonly [number, number, number] => {
  const [flat, up] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const length = Math.hypot(x, z);
  return [(x / length) * flat, up, (z / length) * flat];
};

const NONE = { moon: 0, stars: 0, aurora: 0 } as const;

const HOURS: Hours<Southern> = [
  ['noon', {
    ...NONE, towards: sun(0.56, 0.83, 45),
    zenith: ['#1F62C4', 0.8], middle: ['#4E9BE4', 0.82], low: ['#BCE0F4', 0.86], horizon: ['#FFF6E2', 0.16],
    above: ['#97C0F2', 0.66], below: ['#D9C3A2', 0.1], light: ['#FFF0D6', 1.62], bounce: ['#FFD9A3', 0.44],
    shallow: ['#5FE3D6', 0.72], deep: ['#0C5C9E', 0.62], cloud: ['#FFFFFF', 1],
    clouds: 0.42, lamps: 0, haze: 0.42, mist: 0.0003, wind: 0.54, rain: 0, bow: 0,
    exposure: { brightness: 1, glow: 0.055, vignette: 0.16, contrast: 0.14, shadows: [0.004, 0.006, 0.011] },
  }],
  ['sunset', {
    ...NONE, towards: sun(-0.07, -1, 15.4),
    zenith: ['#2F62B8', 0.72], middle: ['#8AA6DC', 0.74], low: ['#FFCE9A', 0.86], horizon: ['#FFB765', 1.1],
    above: ['#9AAEE6', 0.74], below: ['#C98F8A', 0.15], light: ['#FFBE74', 2.5], bounce: ['#FFA85C', 0.56],
    shallow: ['#5CCFC6', 0.56], deep: ['#154A86', 0.5], cloud: ['#FFE9DC', 0.92],
    clouds: 0.46, lamps: 1.1, haze: 0.38, mist: 0.0005, wind: 0.54, rain: 0, bow: 0,
    exposure: { brightness: 1.04, glow: 0.1, vignette: 0.2, contrast: 0.34, shadows: [0.006, 0.006, 0.012] },
  }],
  ['shower', {
    ...NONE, towards: sun(0.4, 0.92, 19),
    zenith: ['#3F78BE', 0.74], middle: ['#7FB0DC', 0.76], low: ['#D3E4EC', 0.82], horizon: ['#FFE9C4', 0.4],
    above: ['#A9C7EA', 0.64], below: ['#C3B9A4', 0.12], light: ['#FFE0AC', 1.95], bounce: ['#FFD2A0', 0.3],
    shallow: ['#64DACB', 0.62], deep: ['#15567F', 0.55], cloud: ['#EAF1F8', 0.86],
    clouds: 0.7, lamps: 0.3, haze: 0.8, mist: 0.0016, wind: 0.95, rain: 0.55, bow: 1,
    exposure: { brightness: 1.04, glow: 0.09, vignette: 0.22, contrast: 0.24, shadows: [0.006, 0.008, 0.012] },
  }],
];

const COLOURS = {
  zenith: 'uZenith', middle: 'uMiddle', low: 'uLow', horizon: 'uHorizon', above: 'uAbove', below: 'uBelow', light: 'uLight',
  bounce: 'uBounce', shallow: 'uShallow', deep: 'uDeep', cloud: 'uCloud',
} as const;
const NUMBERS = {
  moon: 'uMoon', stars: 'uStars', aurora: 'uAurora', clouds: 'uClouds', lamps: 'uLamps', mist: 'uMist', wind: 'uWind', rain: 'uRain', bow: 'uBow',
} as const;

export const HOUR = declared(COLOURS, NUMBERS);

export const createHour = (mood: Mood): Hour<Southern> => new Hour(HOURS, mood, COLOURS, NUMBERS, 0.9);
