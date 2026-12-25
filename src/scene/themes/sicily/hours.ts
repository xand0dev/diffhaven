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

/** Where the sun stands: a direction on the plan and its height in degrees. The open sea lies towards +z. */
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
    above: ['#8FBBF2', 0.5], below: ['#D9C3A2', 0.1], light: ['#FFF0D6', 1.62], bounce: ['#FFD9A3', 0.34],
    shallow: ['#5FE3D6', 0.72], deep: ['#0C5C9E', 0.62], cloud: ['#FFFFFF', 1],
    clouds: 0.42, lamps: 0, haze: 0.5, mist: 0.0004, wind: 0.62, rain: 0, bow: 0,
    exposure: { brightness: 1, glow: 0.055, vignette: 0.16, shadows: [0.004, 0.006, 0.011] },
  }],
  ['sunset', {
    ...NONE, towards: sun(-0.36, 0.93, 11),
    zenith: ['#3767B4', 0.7], middle: ['#8FAEDA', 0.72], low: ['#FFD2A1', 0.8], horizon: ['#FFB05E', 1],
    above: ['#9DB2E0', 0.44], below: ['#C79F92', 0.12], light: ['#FFB066', 2.35], bounce: ['#FFA45E', 0.3],
    shallow: ['#6CCFC0', 0.5], deep: ['#1A4C7E', 0.46], cloud: ['#FFD9BE', 0.95],
    clouds: 0.5, lamps: 1.1, haze: 0.62, mist: 0.0011, wind: 0.58, rain: 0, bow: 0,
    exposure: { brightness: 1.02, glow: 0.1, vignette: 0.22, shadows: [0.006, 0.006, 0.012] },
  }],
  ['shower', {
    ...NONE, towards: sun(0.4, 0.92, 19),
    zenith: ['#4F7096', 0.62], middle: ['#7F9CB4', 0.66], low: ['#CBD6D8', 0.72], horizon: ['#FFE6BE', 0.4],
    above: ['#A9BFD4', 0.5], below: ['#A9A79E', 0.12], light: ['#FFDFAE', 1.5], bounce: ['#FFD2A0', 0.24],
    shallow: ['#66C9BE', 0.52], deep: ['#1C4F70', 0.5], cloud: ['#DDE4EA', 0.8],
    clouds: 0.86, lamps: 0.3, haze: 1.1, mist: 0.0028, wind: 1.2, rain: 0.62, bow: 1,
    exposure: { brightness: 1.04, glow: 0.09, vignette: 0.22, shadows: [0.006, 0.008, 0.012] },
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
