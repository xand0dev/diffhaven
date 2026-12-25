import {
  DataTexture, FloatType, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RepeatWrapping, RGBAFormat, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from 'three';
import { createRandom } from '../../../domain/random.ts';
import { ScreenPass } from '../../screen.ts';
import { Fourier } from './fourier.ts';

/** Metres covered by one tile of each set of waves, and how far each is turned so that the tiles never line up. */
export const SETS = [
  { tile: 47, turn: 0 },
  { tile: 11.7, turn: 0.62 },
  { tile: 2.9, turn: -0.83 },
] as const;
const GRAVITY = 9.81;
/** Surface tension over density: short ripples run faster than gravity alone would let them. */
const TENSION = 7.4e-5;
/** Metres per second of wind, and metres of open water that it has blown over. A bay between islands, not an ocean. */
const WIND = 5.6;
const FETCH = 2600;
/** Where the wind blows to, in radians from +z. */
export const TOWARDS = 2.75;
/** Points gather at the crests by this much, which makes them sharp. */
const CHOP = 1.05;

export interface Surface {
  /** Displacement in metres (xyz); alpha tells how far the surface is folded: below zero a crest breaks. */
  readonly moves: readonly (Texture | null)[];
  /** Slope along x and z, and the square of the slope, whose average over a pixel tells how rough it is. */
  readonly slopes: readonly (Texture | null)[];
}

/**
 * The wind sea as a sum of all waves that fit into three tiles, tens of thousands of them, each with the pace that water
 * gives to its length. See Tessendorf, "Simulating Ocean Water", and Horvath, "Empirical directional wave spectra".
 */
export class Ocean implements Surface {
  readonly moves: (Texture | null)[] = [null, null, null];
  readonly slopes: (Texture | null)[] = [null, null, null];
  private readonly time = { value: 0 };
  private readonly most: 4 | 16;
  private size = 0;
  /** What is left to do for the next picture of the sea. */
  private work: Generator<undefined, void> | null = null;
  private known = false;
  private parts: { fourier: Fourier; seeds: DataTexture; evolve: ScreenPass; lay: ScreenPass; laid: WebGLRenderTarget[] } | null = null;

  constructor(size: number, most: 4 | 16 = 4) {
    this.most = most;
    this.resize(size);
  }

  resize(size: number): void {
    if (size === this.size) return;
    this.dispose();
    this.size = size;
    const seeds = sow(size);
    const laid = SETS.map(() => make(size));
    this.parts = {
      fourier: new Fourier(size, SETS.length, 2, this.most),
      seeds,
      evolve: new ScreenPass(EVOLVE, { uSize: { value: size }, uTime: this.time, uSeeds: { value: seeds } }, GLSL3),
      lay: new ScreenPass(LAY, { uField0: { value: null }, uField1: { value: null }, uSet: { value: 0 }, uSize: { value: size } }, GLSL3),
      laid,
    };
    laid.forEach(({ textures }, i) => ([this.moves[i], this.slopes[i]] = [textures[0] ?? null, textures[1] ?? null]));
  }

  /** With two `turns` every other frame gets a new sea, and each does half of the work for it. */
  draw(renderer: WebGLRenderer, time: number, turns = 1): void {
    if (!this.parts) return;
    const share = this.known ? Math.ceil((this.parts.fourier.passes + SETS.length) / turns) : Infinity;
    this.work ??= this.next(renderer, time);
    for (let i = 0; i < share; i++) {
      if (!this.work.next().done) continue;
      this.work = null;
      this.known = true;
      return;
    }
  }

  private *next(renderer: WebGLRenderer, time: number): Generator<undefined, void> {
    if (!this.parts) return;
    const { fourier, evolve, lay, laid } = this.parts;
    this.time.value = time;
    const [first, second] = yield* fourier.run(renderer, true, (target) => evolve.draw(renderer, target));
    const { uField0, uField1, uSet } = lay.material.uniforms;
    if (!uField0 || !uField1 || !uSet) return;
    [uField0.value, uField1.value] = [first, second];
    for (const [i, target] of laid.entries()) {
      yield;
      uSet.value = i;
      lay.draw(renderer, target);
    }
  }

  dispose(): void {
    if (!this.parts) return;
    const { fourier, seeds, evolve, lay, laid } = this.parts;
    for (const item of [fourier, seeds, evolve, lay, ...laid]) item.dispose();
    this.parts = null;
    this.work = null;
    this.known = false;
  }
}

const make = (size: number) => {
  const target = new WebGLRenderTarget(size, size, {
    type: HalfFloatType, count: 2, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    generateMipmaps: true, depthBuffer: false,
  });
  for (const texture of target.textures) texture.anisotropy = 8;
  return target;
};

/** The state of every wave at time zero: its own amplitude and that of the wave that runs against it. */
function sow(size: number): DataTexture {
  const random = createRandom(0x5ea);
  const data = new Float32Array(SETS.length * size * size * 4);
  const width = SETS.length * size;
  const peak = 22 * (GRAVITY ** 2 / (WIND * FETCH)) ** (1 / 3);
  const strength = 0.076 * (WIND ** 2 / (FETCH * GRAVITY)) ** 0.22;
  const gauss = (far: number, way: number) => Math.sqrt(-2 * Math.log(1 - far)) * Math.cos(2 * Math.PI * way);

  SETS.forEach(({ tile, turn }, set) => {
    const unit = (2 * Math.PI) / tile;
    // Every length belongs to one set only.
    const next = SETS[set + 1];
    const least = set === 0 ? 0 : (6 * 2 * Math.PI) / tile;
    const most = Math.min(next ? (6 * 2 * Math.PI) / next.tile : Infinity, unit * (size / 2) * 0.92);
    const field = new Float32Array(size * size * 2);
    const wave = (i: number) => (i < size / 2 ? i : i - size);
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        // Every wave takes its share of luck, so that one that is left out changes no other.
        const luck = [random(), random(), random(), random()] as const;
        const [kx, kz] = [wave(column) * unit, wave(row) * unit];
        const k = Math.hypot(kx, kz);
        if (k < 1e-6 || k < least || k >= most) continue;
        const [a, b] = [gauss(luck[0], luck[1]), gauss(luck[2], luck[3])];
        const pace = Math.sqrt(GRAVITY * k + TENSION * k ** 3);
        const slowdown = (GRAVITY + 3 * TENSION * k * k) / (2 * pace);
        const sigma = pace <= peak ? 0.07 : 0.09;
        const energy =
          ((strength * GRAVITY ** 2) / pace ** 5) * Math.exp(-1.25 * (peak / pace) ** 4) * 3.3 ** Math.exp(-((pace - peak) ** 2) / (2 * (sigma * peak) ** 2));
        // Long waves run with the wind, short ones go almost everywhere.
        const off = Math.atan2(kx, kz) + turn - TOWARDS;
        const focus = 1 + 5 * Math.min(1, (peak / pace) ** 1.6);
        const spread = Math.abs(Math.cos(off / 2)) ** (2 * focus) * (0.16 + 0.11 * focus);
        // The formula ends where ripples begin; there the wind keeps feeding them.
        const ripples = 1 + 2.2 * Math.min(1, k / 60);
        const amplitude = Math.sqrt((energy * spread * slowdown * ripples) / k) * unit;
        field.set([(a * amplitude) / Math.SQRT2, (b * amplitude) / Math.SQRT2], (row * size + column) * 2);
      }
    }
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const [here, there] = [(row * size + column) * 2, (((size - row) % size) * size + ((size - column) % size)) * 2];
        data.set([field[here] ?? 0, field[here + 1] ?? 0, field[there] ?? 0, -(field[there + 1] ?? 0)], (row * width + set * size + column) * 4);
      }
    }
  });
  const texture = new DataTexture(data, width, size, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

const EVOLVE = /* glsl */ `
  layout(location = 0) out highp vec4 oFirst;
  layout(location = 1) out highp vec4 oSecond;
  uniform highp sampler2D uSeeds;
  uniform float uTime;
  uniform int uSize;
  const float TILES[3] = float[3](${SETS.map(({ tile }) => tile.toFixed(3)).join(', ')});
  vec2 times(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
  vec2 quarter(vec2 a) { return vec2(-a.y, a.x); }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    int set = at.x / uSize;
    ivec2 n = ivec2(at.x - set * uSize, at.y);
    n -= uSize * ivec2(greaterThanEqual(n, ivec2(uSize / 2)));
    vec2 k = vec2(n) * 6.283185307179586 / TILES[set];
    float size = max(length(k), 1e-5);
    vec2 u = k / size;
    vec4 seed = texelFetch(uSeeds, at, 0);
    float angle = sqrt(${GRAVITY.toFixed(3)} * size + ${TENSION} * size * size * size) * uTime;
    vec2 turn = vec2(cos(angle), sin(angle));
    vec2 h = times(seed.xy, vec2(turn.x, -turn.y)) + times(seed.zw, turn);
    // Real fields travel in pairs, one as the imaginary part of the other.
    vec2 aside = quarter(h);
    vec2 dx = aside * u.x;
    vec2 dz = aside * u.y;
    vec2 dxz = -h * u.x * k.y;
    vec2 hx = quarter(h) * k.x;
    vec2 hz = quarter(h) * k.y;
    vec2 dxx = -h * u.x * k.x;
    vec2 dzz = -h * u.y * k.y;
    oFirst = vec4(dx + quarter(dz), h + quarter(dxz));
    oSecond = vec4(hx + quarter(hz), dxx + quarter(dzz));
  }
`;

const LAY = /* glsl */ `
  layout(location = 0) out highp vec4 oMove;
  layout(location = 1) out highp vec4 oSlope;
  uniform highp sampler2D uField0;
  uniform highp sampler2D uField1;
  uniform int uSet;
  uniform int uSize;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy) + ivec2(uSet * uSize, 0);
    vec4 a = texelFetch(uField0, at, 0);
    vec4 b = texelFetch(uField1, at, 0);
    const float CHOP = ${CHOP.toFixed(3)};
    vec2 stretch = 1.0 + CHOP * b.zw;
    vec2 slope = b.xy / max(stretch, 0.35);
    oMove = vec4(CHOP * a.x, a.z, CHOP * a.y, stretch.x * stretch.y - CHOP * CHOP * a.w * a.w);
    oSlope = vec4(slope, dot(slope, slope), 1.0);
  }
`;
