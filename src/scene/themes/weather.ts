import { Color, Vector3, type IUniform } from 'three';
import type { Exposure } from '../picture.ts';
import type { Mood } from './types.ts';

/** A light: its colour in sRGB and a gain on the linear value. */
export type Light = readonly [colour: string, gain: number];

/** What every look says about an hour. Its other colours and numbers are its own. */
export interface Weather {
  /** Towards the sun, the moon or the lamp that casts the light. */
  readonly towards: readonly [number, number, number];
  readonly haze: number;
  readonly exposure: Exposure;
}

/** The hours that a look has, the first one first. */
export type Hours<W> = readonly [readonly [Mood, W], ...(readonly [Mood, W])[]];

/** An hour of another look is answered with the first one. */
const hourOf = <W>(hours: Hours<W>, mood: Mood): W => (hours.find(([name]) => name === mood) ?? hours[0])[1];

/** The uniforms that hold the fields of an hour. */
export type Names<W, Value> = { readonly [Field in keyof W as W[Field] extends Value ? Field : never]?: string };

/** GLSL for the uniforms of an hour and the direction of its light. The wind belongs to the sea, whose shaders declare it. */
export const declared = (colours: Readonly<Record<string, string>>, numbers: Readonly<Record<string, string>>): string => /* glsl */ `
  ${Object.values(colours).map((name) => `uniform vec3 ${name};`).join('\n  ')}
  ${Object.values(numbers).filter((name) => name !== 'uWind').map((name) => `uniform float ${name};`).join('\n  ')}
  uniform vec3 uKey;
`;

/** Eases a whole look from one hour into another. */
export class Hour<W extends Weather> {
  readonly uniforms: Record<string, IUniform> = { uKey: { value: new Vector3() }, uHushed: { value: 1 } };
  haze = 0;
  exposure: Exposure;
  private readonly hours: Hours<W>;
  private readonly colours: readonly (readonly [keyof W, string])[];
  private readonly numbers: readonly (readonly [keyof W, string])[];
  private readonly seconds: number;
  private wanted: W;
  /** What people have lit goes down when the city answers a question. The buildings that answer take it back. */
  private hushed = 1;

  constructor(hours: Hours<W>, mood: Mood, colours: Names<W, Light>, numbers: Names<W, number>, seconds = 0.87) {
    this.hours = hours;
    this.seconds = seconds;
    this.wanted = hourOf(hours, mood);
    this.exposure = this.wanted.exposure;
    this.colours = Object.entries(colours) as [keyof W, string][];
    this.numbers = Object.entries(numbers) as [keyof W, string][];
    for (const [, name] of this.colours) this.uniforms[name] = { value: new Color(0, 0, 0) };
    for (const [, name] of this.numbers) this.uniforms[name] = { value: 0 };
    this.ease(1);
  }

  get wind(): number {
    return this.uniforms.uWind?.value as number;
  }

  /** Towards the light as it is now. */
  get key(): Vector3 {
    return this.uniforms.uKey?.value as Vector3;
  }

  set(mood: Mood): void {
    this.wanted = hourOf(this.hours, mood);
  }

  hush(on: boolean): void {
    this.hushed = on ? 0.32 : 1;
  }

  update(delta: number): void {
    this.ease(1 - Math.exp(-delta / this.seconds));
  }

  private ease(share: number): void {
    const { wanted, uniforms, hushed, exposure: was } = this;
    const near = (now: number, then: number) => now + (then - now) * share;
    for (const [field, name] of this.colours) (uniforms[name]?.value as Color).lerp(linear(wanted[field] as Light), share);
    for (const [field, name] of this.numbers) {
      const uniform = uniforms[name];
      if (uniform) uniform.value = near(uniform.value as number, (wanted[field] as number) * (name === 'uLamps' ? hushed : 1));
    }
    if (uniforms.uHushed) uniforms.uHushed.value = near(uniforms.uHushed.value as number, hushed);
    this.key.lerp(new Vector3(...wanted.towards).normalize(), share).normalize();
    this.haze = near(this.haze, wanted.haze);
    const then = wanted.exposure;
    this.exposure = {
      brightness: near(was.brightness, then.brightness), glow: near(was.glow, then.glow), vignette: near(was.vignette, then.vignette),
      contrast: near(was.contrast, then.contrast),
      shadows: [near(was.shadows[0], then.shadows[0]), near(was.shadows[1], then.shadows[1]), near(was.shadows[2], then.shadows[2])],
    };
  }
}

const linear = ([name, gain]: Light): Color => new Color(name).multiplyScalar(gain);
