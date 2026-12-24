import { Color, Matrix4, Vector3, Vector4, type DataTexture, type IUniform } from 'three';
import type { Exposure } from '../../picture.ts';
import type { Mood } from '../types.ts';

/** Greys of steel and one red. Every colour of the blocks is named here. */
export const PALETTE = {
  pit: '#0a0b0c',
  coal: '#151618',
  iron: '#24262a',
  steel: '#5a5f66',
  silver: '#9ea4ad',
  paper: '#f2f3f5',
  lamp: '#fff1e0',
  red: '#ff2a2a',
  deepRed: '#e0101a',
} as const;

export function ink(name: keyof typeof PALETTE, gain = 1): string {
  const { r, g, b } = new Color(PALETTE[name]);
  return `vec3(${[r, g, b].map((channel) => (channel * gain).toFixed(5)).join(', ')})`;
}

export interface SharedUniforms {
  [name: string]: IUniform;
  uTime: IUniform<number>;
  uHaze: IUniform<number>;
  uPlan: IUniform<DataTexture>;
  uPlanRect: IUniform<Vector4>;
  /** One row for each thing that is known about a building, see `parcels.ts`. */
  uParcels: IUniform<DataTexture>;
  /** Place of the boat, and whether there is one. */
  uBoat: IUniform<Vector4>;
  /** Where its headlight points. */
  uBeam: IUniform<Vector3>;
  uAboard: IUniform<Matrix4>;
}

/** One hour and weather. The wind is that of the harbour, so that the boat floats the same in both looks. */
interface Weather {
  readonly void: readonly [string, number];
  /** Glow behind the city, on the side of `key`. */
  readonly horizon: readonly [string, number];
  readonly key: readonly [string, number];
  readonly fill: readonly [string, number];
  readonly from: readonly [number, number, number];
  readonly haze: number;
  /** Share of the falling digits that are there. */
  readonly digits: number;
  readonly wind: number;
  readonly exposure: Exposure;
}

const WEATHER: Readonly<Record<Mood, Weather>> = {
  night: {
    void: ['#050506', 1], horizon: ['#24262a', 0.9], key: ['#dfe5ee', 1.35], fill: ['#7a8088', 0.5], from: [-0.46, 0.8, 0.38],
    haze: 1, digits: 0.42, wind: 0.66, exposure: { brightness: 1.1, glow: 0.13, vignette: 0.5, shadows: [0.0008, 0.0008, 0.001] },
  },
  dawn: {
    void: ['#0a0708', 1], horizon: ['#e0101a', 0.4], key: ['#ffe0d0', 1.3], fill: ['#7d7475', 0.52], from: [0.5, 0.42, -0.76],
    haze: 0.85, digits: 0.16, wind: 0.62, exposure: { brightness: 1.12, glow: 0.15, vignette: 0.4, shadows: [0.0016, 0.0008, 0.0009] },
  },
  rain: {
    void: ['#060607', 1], horizon: ['#2f3236', 0.8], key: ['#b4b9c0', 0.95], fill: ['#7a8088', 0.5], from: [-0.3, 0.92, 0.25],
    haze: 1.5, digits: 1, wind: 1.45, exposure: { brightness: 1.12, glow: 0.17, vignette: 0.48, shadows: [0.001, 0.001, 0.0012] },
  },
};

const COLOURS = { void: 'uVoid', horizon: 'uHorizon', key: 'uKeyLight', fill: 'uFill' } as const;
const NAMES = Object.keys(COLOURS) as (keyof typeof COLOURS)[];
const linear = ([name, gain]: readonly [string, number]): Color => new Color(name).multiplyScalar(gain);

/** Eases from one weather into another. */
export class Moods {
  readonly uniforms = {
    uVoid: { value: new Color() }, uHorizon: { value: new Color() }, uKeyLight: { value: new Color() }, uFill: { value: new Color() },
    uKey: { value: new Vector3() }, uDigits: { value: 0 }, uWind: { value: 0 },
  };
  haze = 1;
  exposure: Exposure;
  private wanted: Weather;

  constructor(mood: Mood) {
    this.wanted = WEATHER[mood];
    this.exposure = this.wanted.exposure;
    this.ease(1);
  }

  set(mood: Mood): void {
    this.wanted = WEATHER[mood];
  }

  update(delta: number): void {
    this.ease(1 - Math.exp(-delta * 1.2));
  }

  private ease(share: number): void {
    const { wanted, uniforms, exposure: was } = this;
    const near = (now: number, then: number) => now + (then - now) * share;
    for (const name of NAMES) uniforms[COLOURS[name]].value.lerp(linear(wanted[name]), share);
    uniforms.uKey.value.lerp(new Vector3(...wanted.from).normalize(), share).normalize();
    uniforms.uDigits.value = near(uniforms.uDigits.value, wanted.digits);
    uniforms.uWind.value = near(uniforms.uWind.value, wanted.wind);
    this.haze = near(this.haze, wanted.haze);
    const then = wanted.exposure;
    this.exposure = {
      brightness: near(was.brightness, then.brightness), glow: near(was.glow, then.glow), vignette: near(was.vignette, then.vignette),
      shadows: [near(was.shadows[0], then.shadows[0]), near(was.shadows[1], then.shadows[1]), near(was.shadows[2], then.shadows[2])],
    };
  }
}

/** Light and dark for everything in this look. */
export const LIGHT = /* glsl */ `
  uniform vec3 uVoid;
  uniform vec3 uHorizon;
  uniform vec3 uKeyLight;
  uniform vec3 uFill;
  uniform vec3 uKey;
  uniform float uTime;
  uniform float uHaze;
  uniform vec4 uBoat;
  uniform vec3 uBeam;

  float hash1(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  vec3 emptiness(vec3 dir) {
    float up = max(dir.y, 0.0);
    float side = dot(normalize(dir.xz + 1e-5), normalize(uKey.xz)) * 0.5 + 0.5;
    return uVoid + uHorizon * (exp(-up * 7.0) * 0.32 + exp(-up * 26.0) * 0.5) * mix(0.25, 1.0, side * side);
  }

  /** What is far away sinks into the dark. */
  vec3 sunk(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1e-3);
    return mix(color, emptiness(vec3(dir.x, abs(dir.y) * 0.4 + 0.015, dir.z)), 1.0 - exp(-pow(distance * uHaze, 1.5)));
  }

  vec3 lightOn(vec3 normal) {
    return uFill * (0.55 + 0.45 * normal.y) + uKeyLight * max(dot(normal, uKey), 0.0);
  }

  /** The boat glows red from below and looks ahead with a white eye. */
  vec3 boatLight(vec3 world, vec3 normal) {
    if (uBoat.w < 0.5) return vec3(0.0);
    vec3 way = world - uBoat.xyz;
    float far = length(way);
    vec3 dir = way / max(far, 0.01);
    float facing = 0.3 + 0.7 * max(dot(normal, -dir), 0.0);
    float cone = smoothstep(0.9, 0.99, dot(dir, uBeam));
    return (${ink('red')} * 0.75 / (1.0 + far * far * 0.09) + ${ink('paper')} * cone * 1.7 / (1.0 + far * far * 0.004)) * facing;
  }
`;

/** Digits as small pictures of five by seven points. */
export const DIGITS = /* glsl */ `
  const int ZERO[7] = int[7](14, 17, 17, 17, 17, 17, 14);
  const int ONE[7] = int[7](4, 12, 4, 4, 4, 4, 14);
  /** The place runs from 0 to 1 over the digit, up and to the right. */
  float digit(vec2 at, bool one) {
    if (at.x < 0.0 || at.y < 0.0 || at.x >= 1.0 || at.y >= 1.0) return 0.0;
    int row = 6 - int(at.y * 7.0);
    int bits = one ? ONE[row] : ZERO[row];
    return float((bits >> (4 - int(at.x * 5.0))) & 1);
  }
`;
