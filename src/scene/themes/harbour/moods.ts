import { Vector3 } from 'three';
import type { Mood } from '../types.ts';
import { declared, Hour, type Hours, type Light, type Weather } from '../weather.ts';

/** One hour and weather of the harbour. */
interface Northern extends Weather {
  readonly zenith: Light;
  readonly middle: Light;
  readonly low: Light;
  /** The brighter side of the horizon. */
  readonly horizon: Light;
  /** Light from the dome on surfaces that look up, and that look down. */
  readonly above: Light;
  readonly below: Light;
  /** Moon or morning. */
  readonly light: Light;
  readonly moon: number;
  readonly stars: number;
  readonly aurora: number;
  readonly clouds: number;
  /** Strength of everything lit by people. */
  readonly lamps: number;
  /** Mist that lies on the water. */
  readonly mist: number;
  readonly wind: number;
  readonly rain: number;
}

/** Azimuth of the bright side: behind the city, seen from the open water. */
const behind = (x: number, z: number, height: number): readonly [number, number, number] => {
  const { x: a, y: b, z: c } = new Vector3(x, 0, z).normalize().setY(height).normalize();
  return [a, b, c];
};

const WEATHER: Hours<Northern> = [
  ['night', {
    zenith: ['#081327', 0.62], middle: ['#143356', 0.62], low: ['#3d6786', 0.5], horizon: ['#8fb4c4', 0.16],
    above: ['#7fa6c4', 0.25], below: ['#1f3a52', 0.5], light: ['#bcd6ea', 0.36], towards: behind(0.66, -0.75, 0.3),
    moon: 1, stars: 1, aurora: 1, clouds: 0.55, lamps: 2.3, haze: 0.62, mist: 0.0062, wind: 0.66, rain: 0,
    exposure: { brightness: 1.36, glow: 0.12, vignette: 0.42, contrast: 0.16, shadows: [0.0006, 0.0014, 0.0026] },
  }],
  ['dawn', {
    zenith: ['#2b4a78', 0.72], middle: ['#8797b8', 0.72], low: ['#d8b0a6', 0.62], horizon: ['#ff9f5c', 1.9],
    above: ['#a8b2cc', 0.46], below: ['#3c4458', 0.5], light: ['#ffae70', 1.7], towards: behind(0.55, -0.835, 0.115),
    moon: 0, stars: 0.05, aurora: 0, clouds: 1, lamps: 1.5, haze: 0.56, mist: 0.0052, wind: 0.62, rain: 0,
    exposure: { brightness: 1.08, glow: 0.13, vignette: 0.26, contrast: 0.42, shadows: [0.0012, 0.0013, 0.002] },
  }],
  ['rain', {
    zenith: ['#141f2b', 0.8], middle: ['#2a3b48', 0.75], low: ['#5b7181', 0.6], horizon: ['#8fa1a8', 0.3],
    above: ['#8ea3b0', 0.24], below: ['#22323e', 0.5], light: ['#9fb4c2', 0.08], towards: behind(0.55, -0.835, 0.5),
    moon: 0, stars: 0, aurora: 0, clouds: 0.5, lamps: 2, haze: 1.5, mist: 0.0095, wind: 1.45, rain: 1,
    exposure: { brightness: 1.5, glow: 0.18, vignette: 0.42, contrast: 0.24, shadows: [0.0008, 0.0015, 0.0022] },
  }],
];

const COLOURS = {
  zenith: 'uZenith', middle: 'uMiddle', low: 'uLow', horizon: 'uHorizon', above: 'uAbove', below: 'uBelow', light: 'uLight',
} as const;
const NUMBERS = { moon: 'uMoon', stars: 'uStars', aurora: 'uAurora', clouds: 'uClouds', lamps: 'uLamps', mist: 'uMist', wind: 'uWind', rain: 'uRain' } as const;

export const MOOD = declared(COLOURS, NUMBERS);

export const createHour = (mood: Mood): Hour<Northern> => new Hour(WEATHER, mood, COLOURS, NUMBERS);
