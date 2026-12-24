import type { Rect } from '../domain/types.ts';

const GRAVITY = 9.81;

interface Wave {
  /** Direction of travel in radians, 0 towards +z. */
  readonly heading: number;
  readonly length: number;
  readonly amplitude: number;
  readonly phase: number;
}

/** The long waves. They come in from the open side of the harbour and carry everything that floats. */
export const SWELL: readonly Wave[] = [
  { heading: 2.72, length: 38, amplitude: 0.17, phase: 0.4 },
  { heading: 3.35, length: 24, amplitude: 0.11, phase: 2.1 },
  { heading: 2.2, length: 15.5, amplitude: 0.068, phase: 4.7 },
  { heading: 3.7, length: 10.2, amplitude: 0.04, phase: 1.3 },
  { heading: 2.95, length: 6.9, amplitude: 0.022, phase: 5.5 },
];

/** Between the islands the sea is sheltered; this far outside it has its full height. */
const OPEN_WATER = 240;
const SHELTERED = 0.45;
const OPEN = 2;

/** Height of the sea at one place and moment. The surface that is drawn uses the same table, see `seaShader`. */
export class Sea {
  /** Strength of the wind: 1 on a quiet night. */
  wind = 1;
  private readonly city: Rect;

  constructor(city: Rect) {
    this.city = city;
  }

  height(x: number, z: number, time: number): number {
    let height = 0;
    for (const { heading, length, amplitude, phase } of SWELL) {
      const k = (2 * Math.PI) / length;
      height += amplitude * Math.sin(k * (Math.sin(heading) * x + Math.cos(heading) * z) - Math.sqrt(GRAVITY * k) * time + phase);
    }
    return height * this.exposure(x, z) * this.wind;
  }

  private exposure(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.city;
    const away = Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
    const t = Math.min(1, away / OPEN_WATER);
    return SHELTERED + (OPEN - SHELTERED) * t * t * (3 - 2 * t);
  }
}

const f = (value: number): string => value.toFixed(6);

/**
 * `vec3 swell(vec2 place, float time, float grain)` gives the height and the slope along x and z. `grain` is the distance
 * between two samples in metres: waves that are too short for it fade out instead of flickering.
 */
export const seaShader = /* glsl */ `
  /** Bounds of the city: least x and z, greatest x and z. */
  uniform vec4 uShelter;
  uniform float uWind;
  vec3 swell(vec2 place, float time, float grain) {
    vec3 sum = vec3(0.0);
    float angle;
    ${SWELL.map(({ heading, length, amplitude, phase }) => {
      const k = (2 * Math.PI) / length;
      const [x, z] = [k * Math.sin(heading), k * Math.cos(heading)];
      return `angle = dot(place, vec2(${f(x)}, ${f(z)})) - ${f(Math.sqrt(GRAVITY * k))} * time + ${f(phase)};
    sum += ${f(amplitude)} * smoothstep(0.42, 0.2, grain / ${f(length)}) * vec3(sin(angle), cos(angle) * vec2(${f(x)}, ${f(z)}));`;
    }).join('\n    ')}
    float away = length(max(max(uShelter.xy - place, place - uShelter.zw), 0.0));
    return sum * mix(${f(SHELTERED)}, ${f(OPEN)}, smoothstep(0.0, ${f(OPEN_WATER)}, away)) * uWind;
  }
`;
