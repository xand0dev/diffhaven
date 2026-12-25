import { Color, Vector3, type IUniform } from 'three';
import type { Exposure } from '../../picture.ts';
import type { Mood } from '../types.ts';

/** One hour and weather of the harbour. Colours are sRGB, gains are linear. */
interface Weather {
  readonly zenith: readonly [string, number];
  readonly middle: readonly [string, number];
  readonly low: readonly [string, number];
  /** The brighter side of the horizon. */
  readonly horizon: readonly [string, number];
  /** Light from the dome on surfaces that look up, and that look down. */
  readonly above: readonly [string, number];
  readonly below: readonly [string, number];
  /** Moon or morning, from the direction of `key`. */
  readonly light: readonly [string, number];
  readonly key: readonly [number, number, number];
  readonly moon: number;
  readonly stars: number;
  readonly aurora: number;
  readonly clouds: number;
  /** Strength of everything lit by people. */
  readonly lamps: number;
  /** Air far away, and mist that lies on the water. */
  readonly haze: number;
  readonly mist: number;
  readonly wind: number;
  readonly rain: number;
  readonly brightness: number;
  readonly glow: number;
  readonly vignette: number;
  readonly shadows: readonly [number, number, number];
}

/** Azimuth of the bright side: behind the city, seen from the open water. */
const towards = (x: number, z: number, height: number): readonly [number, number, number] => {
  const { x: a, y: b, z: c } = new Vector3(x, 0, z).normalize().setY(height).normalize();
  return [a, b, c];
};

const WEATHER: Readonly<Record<Mood, Weather>> = {
  night: {
    zenith: ['#081327', 0.62], middle: ['#143356', 0.62], low: ['#3d6786', 0.5], horizon: ['#8fb4c4', 0.16],
    above: ['#7fa6c4', 0.25], below: ['#1f3a52', 0.5], light: ['#bcd6ea', 0.36], key: towards(0.66, -0.75, 0.3),
    moon: 1, stars: 1, aurora: 1, clouds: 0.55, lamps: 2.3, haze: 0.62, mist: 0.0062, wind: 0.66, rain: 0,
    brightness: 1.12, glow: 0.115, vignette: 0.42, shadows: [0.0006, 0.0014, 0.0026],
  },
  dawn: {
    zenith: ['#2b4a78', 0.72], middle: ['#8797b8', 0.72], low: ['#d8b0a6', 0.62], horizon: ['#ff9f5c', 1.9],
    above: ['#a8b2cc', 0.46], below: ['#3c4458', 0.5], light: ['#ffae70', 1.7], key: towards(0.55, -0.835, 0.115),
    moon: 0, stars: 0.05, aurora: 0, clouds: 1, lamps: 1.5, haze: 0.56, mist: 0.0052, wind: 0.62, rain: 0,
    brightness: 1.08, glow: 0.13, vignette: 0.26, shadows: [0.0012, 0.0013, 0.002],
  },
  rain: {
    zenith: ['#141f2b', 0.8], middle: ['#2a3b48', 0.75], low: ['#4c6170', 0.55], horizon: ['#7d8f98', 0.2],
    above: ['#8ea3b0', 0.24], below: ['#22323e', 0.5], light: ['#9fb4c2', 0.08], key: towards(0.55, -0.835, 0.5),
    moon: 0, stars: 0, aurora: 0, clouds: 0.5, lamps: 2, haze: 1.5, mist: 0.0095, wind: 1.45, rain: 1,
    brightness: 1.12, glow: 0.17, vignette: 0.4, shadows: [0.0008, 0.0015, 0.0022],
  },
};

const NAMES = {
  zenith: 'uZenith', middle: 'uMiddle', low: 'uLow', horizon: 'uHorizon', above: 'uAbove', below: 'uBelow', light: 'uLight',
} as const;
const COLOURS = Object.keys(NAMES) as (keyof typeof NAMES)[];
const NUMBERS = { moon: 'uMoon', stars: 'uStars', aurora: 'uAurora', clouds: 'uClouds', lamps: 'uLamps', mist: 'uMist', wind: 'uWind', rain: 'uRain' } as const;
const SCALARS = Object.keys(NUMBERS) as (keyof typeof NUMBERS)[];

/** Declarations that match `Moods.uniforms`. */
export const MOOD = /* glsl */ `
  ${COLOURS.map((name) => `uniform vec3 ${NAMES[name]};`).join('\n  ')}
  ${SCALARS.filter((name) => name !== 'wind').map((name) => `uniform float ${NUMBERS[name]};`).join('\n  ')}
  uniform vec3 uKey;
`;

const linear = ([name, gain]: readonly [string, number]): Color => new Color(name).multiplyScalar(gain);
const SECONDS = 2.6;

/** Eases the whole harbour from one weather into another. */
export class Moods {
  readonly uniforms: Record<string, IUniform> = {};
  haze = 1;
  exposure: Exposure;
  private wanted: Weather;
  /** The street lights go down when the city answers a question. The shader of the buildings that answer takes it back. */
  private hushed = 1;

  constructor(mood: Mood) {
    const now = WEATHER[mood];
    this.wanted = now;
    this.haze = now.haze;
    this.exposure = exposureOf(now);
    for (const name of COLOURS) this.uniforms[NAMES[name]] = { value: linear(now[name]) };
    for (const name of SCALARS) this.uniforms[NUMBERS[name]] = { value: now[name] };
    this.uniforms.uHushed = { value: 1 };
    this.uniforms.uKey = { value: new Vector3(...now.key) };
  }

  get wind(): number {
    return this.uniforms.uWind?.value as number;
  }

  set(mood: Mood): void {
    this.wanted = WEATHER[mood];
  }

  hush(on: boolean): void {
    this.hushed = on ? 0.32 : 1;
  }

  update(delta: number): void {
    const { wanted, uniforms } = this;
    const ease = 1 - Math.exp((-delta * 3) / SECONDS);
    const near = (now: number, then: number) => now + (then - now) * ease;
    for (const name of COLOURS) (uniforms[NAMES[name]]?.value as Color).lerp(linear(wanted[name]), ease);
    for (const name of SCALARS) {
      const uniform = uniforms[NUMBERS[name]];
      if (uniform) uniform.value = near(uniform.value as number, wanted[name] * (name === 'lamps' ? this.hushed : 1));
    }
    if (uniforms.uHushed) uniforms.uHushed.value = near(uniforms.uHushed.value as number, this.hushed);
    (uniforms.uKey?.value as Vector3).lerp(new Vector3(...wanted.key), ease).normalize();
    this.haze = near(this.haze, wanted.haze);
    const { brightness, glow, vignette, shadows } = this.exposure;
    this.exposure = {
      brightness: near(brightness, wanted.brightness),
      glow: near(glow, wanted.glow),
      vignette: near(vignette, wanted.vignette),
      shadows: [near(shadows[0], wanted.shadows[0]), near(shadows[1], wanted.shadows[1]), near(shadows[2], wanted.shadows[2])],
    };
  }
}

const exposureOf = ({ brightness, glow, vignette, shadows }: Weather): Exposure => ({ brightness, glow, vignette, shadows });
