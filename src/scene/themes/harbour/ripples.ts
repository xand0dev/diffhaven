import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { createRandom } from '../../../domain/random.ts';
import { ScreenPass } from '../../screen.ts';

/** Metres covered by one tile of long and of short ripples. */
export const RIPPLE_TILES = [31, 5.3] as const;
/** Mean square slope of each set on a quiet night. */
export const RIPPLE_SLOPE = [0.0021, 0.0036] as const;
const WAVES = 44;
const GRAVITY = 9.81;
/** Surface tension over density: short ripples run faster than gravity alone would let them. */
const TENSION = 7.4e-5;

/**
 * Small waves as a sum of moving sines, each with the speed that water gives to its length. The result tiles, because
 * every wave fits a whole number of times into its tile. Red and green hold the slope of the long set, blue and alpha
 * the slope of the short one.
 */
export class Ripples {
  private readonly pass: ScreenPass;
  private target: WebGLRenderTarget;
  private readonly time = { value: 0 };

  constructor(size: number) {
    this.target = make(size);
    this.pass = new ScreenPass(FRAGMENT, { uTime: this.time, uLong: { value: spectrum(0) }, uShort: { value: spectrum(1) } }, { WAVES });
  }

  get texture(): Texture {
    return this.target.texture;
  }

  resize(size: number): void {
    if (size === this.target.width) return;
    this.target.dispose();
    this.target = make(size);
  }

  draw(renderer: WebGLRenderer, time: number): void {
    this.time.value = time;
    this.pass.draw(renderer, this.target);
  }

  dispose(): void {
    this.target.dispose();
    this.pass.dispose();
  }
}

const make = (size: number) => {
  const target = new WebGLRenderTarget(size, size, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    generateMipmaps: true, depthBuffer: false,
  });
  target.texture.anisotropy = 8;
  return target;
};

/** Whole wave numbers, the slope amplitude and the pace of each wave. */
function spectrum(set: 0 | 1): Vector4[] {
  const random = createRandom(0x5ea + set);
  const tile = RIPPLE_TILES[set];
  const waves = Array.from({ length: WAVES }, (_, i) => {
    const share = (i + random()) / WAVES;
    const number = 2 * (set === 0 ? 11 : 17) ** share;
    // Most waves run with the wind, short ones less strictly.
    const spread = (random() + random() + random() - 1.5) * (1 + share * 1.1);
    const angle = 2.75 + spread;
    const [x, z] = [Math.round(number * Math.sin(angle)), Math.round(number * Math.cos(angle))];
    const k = (2 * Math.PI * Math.max(1, Math.hypot(x, z))) / tile;
    const strength = Math.cos(Math.min(1.5, Math.abs(spread) * 0.8)) * (0.6 + random() * 0.8) * (1 - share * 0.35);
    return { wave: new Vector4(x, z, strength, Math.sqrt(GRAVITY * k + TENSION * k ** 3)), strength };
  });
  const energy = waves.reduce((sum, { strength }) => sum + (strength * strength) / 2, 0);
  const gain = Math.sqrt(RIPPLE_SLOPE[set] / energy);
  for (const { wave } of waves) wave.z *= gain;
  return waves.map(({ wave }) => wave);
}

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec4 uLong[WAVES];
  uniform vec4 uShort[WAVES];
  varying vec2 vUv;

  vec2 slopes(vec4 wave, float phase) {
    float angle = 6.2831853 * dot(vUv, wave.xy) - wave.w * uTime + phase;
    // A crest is narrower than a trough.
    return normalize(wave.xy + vec2(1e-5)) * wave.z * (cos(angle) - 0.22 * sin(2.0 * angle));
  }

  void main() {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < WAVES; i++) {
      sum.xy += slopes(uLong[i], float(i) * 2.399);
      sum.zw += slopes(uShort[i], float(i) * 1.713 + 1.0);
    }
    gl_FragColor = sum;
  }
`;
