import { Color, type DataTexture, type IUniform, type Matrix4, type Vector3, type Vector4 } from 'three';
import type { Mood } from '../types.ts';
import { declared, Hour, type Hours, type Light, type Weather } from '../weather.ts';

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
  /** The edge of a change: where it began, how far it has come, and 1 while this look arrives, -1 while it leaves. */
  uFront: IUniform<Vector4>;
  uAboard: IUniform<Matrix4>;
}

/** One hour and weather. The wind is that of the harbour, so that the boat floats the same in both looks. */
interface Dark extends Weather {
  readonly void: Light;
  /** Glow behind the city, on the side of the key light. */
  readonly horizon: Light;
  readonly key: Light;
  /** The great disc behind the city, laid out in squares. */
  readonly disc: Light;
  readonly fill: Light;
  /** Share of the falling digits that are there. */
  readonly digits: number;
  readonly wind: number;
}

/** The light stands behind the city, seen from the open water, as in the north. */
const low = (x: number, z: number, height: number): readonly [number, number, number] => {
  const flat = Math.sqrt(1 - height * height) / Math.hypot(x, z);
  return [x * flat, height, z * flat];
};

const WEATHER: Hours<Dark> = [
  ['night', {
    void: ['#07080b', 1], horizon: ['#8d99ab', 0.42], key: ['#dfe8f6', 2.3], disc: ['#eef3fb', 1.15], fill: ['#8f99a9', 0.64], towards: low(0.5, -0.82, 0.21),
    haze: 1, digits: 0.42, wind: 0.66, exposure: { brightness: 1.1, glow: 0.13, vignette: 0.5, contrast: 0.1, shadows: [0.0008, 0.0008, 0.001] },
  }],
  ['dawn', {
    void: ['#0a0708', 1], horizon: ['#ff2a1a', 0.75], key: ['#ff8a68', 2.6], disc: ['#ff3020', 2.1], fill: ['#8d8486', 0.5], towards: low(0.5, -0.82, 0.13),
    haze: 0.85, digits: 0.16, wind: 0.62, exposure: { brightness: 1.12, glow: 0.15, vignette: 0.4, contrast: 0.1, shadows: [0.0016, 0.0008, 0.0009] },
  }],
  ['rain', {
    void: ['#08090b', 1], horizon: ['#77808c', 0.36], key: ['#c4ccd8', 1.5], disc: ['#c4ccd8', 0.2], fill: ['#8a93a0', 0.62], towards: low(0.5, -0.82, 0.32),
    haze: 1.5, digits: 1, wind: 1.45, exposure: { brightness: 1.12, glow: 0.17, vignette: 0.48, contrast: 0.1, shadows: [0.001, 0.001, 0.0012] },
  }],
];

const COLOURS = { void: 'uVoid', horizon: 'uHorizon', key: 'uKeyLight', disc: 'uDisc', fill: 'uFill' } as const;
const NUMBERS = { digits: 'uDigits', wind: 'uWind' } as const;

export const createHour = (mood: Mood): Hour<Dark> => new Hour(WEATHER, mood, COLOURS, NUMBERS, 0.83);

/** Light and dark for everything in this look. */
export const LIGHT = /* glsl */ `
  ${declared(COLOURS, {})}
  uniform float uTime;
  uniform float uHaze;
  uniform vec4 uBoat;
  uniform vec3 uBeam;
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;

  float hash1(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  vec3 emptiness(vec3 dir) {
    float up = max(dir.y, 0.0);
    float side = dot(normalize(dir.xz + 1e-5), normalize(uKey.xz)) * 0.5 + 0.5;
    float near = max(dot(dir, uKey), 0.0);
    return uVoid + uHorizon * ((exp(-up * 5.0) * 0.3 + exp(-up * 22.0) * 0.45) * mix(0.16, 1.0, side * side * side) + pow(near, 14.0) * 0.3 + pow(near, 90.0) * 0.4);
  }

  /** What is far away sinks into the dark. */
  vec3 sunk(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1e-3);
    return mix(color, emptiness(vec3(dir.x, abs(dir.y) * 0.4 + 0.015, dir.z)), 1.0 - exp(-pow(distance * uHaze, 1.5)));
  }

  vec3 lightOn(vec3 normal) {
    // Each side of a cube has a light of its own, so that no two faces of a corner run together.
    return uFill * (0.42 + 0.4 * normal.y + 0.2 * normal.x + 0.12 * normal.z) + uKeyLight * max(dot(normal, uKey), 0.0);
  }

  /** Pools of light around the lamps, on the street and up the walls. */
  vec3 lampLight(vec3 world, vec3 normal) {
    vec2 uv = (world.xz + normal.xz * 0.6 - uPlanRect.xy) * uPlanRect.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
    float height = world.y - 1.4;
    float pool = textureLod(uPlan, uv, 0.0).b * smoothstep(-1.2, 0.4, height) * exp(-max(height - 3.0, 0.0) * 0.45);
    return ${ink('lamp')} * pool * pool * (normal.y < -0.5 ? 0.0 : 1.5);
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
