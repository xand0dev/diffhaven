import {
  ClampToEdgeWrapping, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Vector2, Vector3, Vector4, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from 'three';
import { ScreenPass } from '../../screen.ts';
import type { BoatView } from '../types.ts';
import { Fourier } from './fourier.ts';
import { DRAUGHT, hullShader } from './hull.ts';
import type { SharedUniforms } from './shading.ts';

/** Side of the water around the boat that remembers it, in metres. */
export const WAKE_REACH = 92;

/**
 * Waves of the boat on a grid that travels with it. The hull is a weight that is pushed over the water, and every wave
 * it starts runs with the pace that deep water gives to its length. The wedge with its feathers and the long waves
 * across it come out of that by themselves. Red is the height, green the potential below the surface.
 */
export class Wake {
  /** Centre of the grid, its side in metres, and whether there is one. */
  readonly rect = new Vector4(0, 0, WAKE_REACH, 0);
  /** The same for the picture that is being made. */
  private readonly grid = new Vector4(0, 0, WAKE_REACH, 1);
  private work: Generator<undefined, void> | null = null;
  /** Seconds that the water has still to go on. */
  private owed = 0;
  private readonly most: 4 | 16;
  private size = 0;
  private parts: Parts | null = null;
  private readonly before = new Vector3();
  private readonly hull = { value: new Vector3() };
  private readonly hullBefore = { value: new Vector3() };
  private readonly shift = { value: new Vector2() };
  private readonly thrust = { value: new Vector3() };
  private readonly delta = { value: 1 / 60 };
  private readonly seconds = { value: 0 };
  private readonly still = { value: false };
  private readonly shared: Pick<SharedUniforms, 'uPlan' | 'uPlanRect'>;
  private fresh = true;

  constructor(size: number, shared: Pick<SharedUniforms, 'uPlan' | 'uPlanRect'>, most: 4 | 16 = 4) {
    this.shared = shared;
    this.most = most;
    this.resize(size);
  }

  /** Height, slope along x and z, foam. */
  get texture(): Texture | null {
    return this.parts?.view.texture ?? null;
  }

  resize(size: number): void {
    if (size === this.size) return;
    this.dispose();
    this.size = size;
    this.fresh = true;
    if (size === 0) return;
    const fourier = new Fourier(size, 1, 1, this.most);
    const back = new Fourier(size, 1, 1, this.most);
    const [state, foam, view] = [{ value: null as Texture | null }, { value: null as Texture | null }, { value: null as Texture | null }];
    const common = {
      uRect: { value: this.grid }, uShift: this.shift, uSize: { value: size }, uHull: this.hull, uHullBefore: this.hullBefore, uThrust: this.thrust, uDelta: this.delta,
      uSeconds: this.seconds, uStill: this.still, uPlan: this.shared.uPlan, uPlanRect: this.shared.uPlanRect, uState: state, uFoam: foam,
    };
    this.parts = {
      fourier, back, state, foam, spectrum: view,
      press: new ScreenPass(PRESS, common, GLSL3),
      churn: new ScreenPass(CHURN, common),
      travel: new ScreenPass(TRAVEL, { uSize: { value: size }, uSpectrum: view, uDelta: this.delta }, GLSL3),
      show: new ScreenPass(SHOW, common),
      foams: [make(size), make(size)],
      view: make(size, true),
    };
  }

  /** With two `turns` the water goes on in every other frame by twice the time, and each frame does half of the work. */
  advance(renderer: WebGLRenderer, delta: number, boat: Readonly<BoatView> | null, turns = 1): void {
    const { parts } = this;
    if (!boat || !parts) {
      this.rest();
      return;
    }
    this.owed += delta;
    if (!this.work) {
      if (this.owed <= 0) return;
      this.begin(boat, turns);
      this.work = this.next(renderer, parts);
    }
    const share = this.still.value ? Infinity : Math.ceil((parts.fourier.passes + parts.back.passes + 2) / turns);
    for (let i = 0; i < share; i++) {
      if (!this.work.next().done) continue;
      this.work = null;
      this.rect.copy(this.grid);
      return;
    }
  }

  private rest(): void {
    this.rect.w = 0;
    this.owed = 0;
    this.work = null;
    this.fresh = true;
  }

  private begin(boat: Readonly<BoatView>, turns: number): void {
    const { size, grid, before, owed } = this;
    const metres = WAKE_REACH / size;
    // The picture is ready one frame later and shown for two. The hull has to be where the boat will be then.
    const ahead = turns > 1 ? boat.speed * owed * 0.75 : 0;
    const [bx, bz] = [boat.x + Math.sin(boat.heading) * ahead, boat.z + Math.cos(boat.heading) * ahead];
    const [x, z] = [Math.round(bx / metres) * metres, Math.round(bz / metres) * metres];
    this.still.value = this.fresh || Math.hypot(bx - before.x, bz - before.y) > 12;
    if (this.still.value) {
      before.set(bx, bz, boat.heading);
      grid.set(x, z, WAKE_REACH, 1);
      this.fresh = false;
    }
    this.delta.value = Math.min(owed, 0.05 * turns);
    this.seconds.value = (this.seconds.value + owed) % 61;
    this.owed = 0;
    this.hullBefore.value.copy(before);
    before.set(bx, bz, boat.heading);
    this.hull.value.copy(before);
    this.thrust.value.set(boat.power, boat.speed, boat.rudder);
    // The grid moves in whole cells, so that nothing is blurred by being copied.
    this.shift.value.set(Math.round((x - grid.x) / metres), Math.round((z - grid.y) / metres));
    grid.x = x;
    grid.y = z;
  }

  private *next(renderer: WebGLRenderer, parts: Parts): Generator<undefined, void> {
    const [foam, next] = parts.foams;
    parts.foam.value = foam.texture;
    parts.churn.draw(renderer, next);
    parts.foams = [next, foam];
    parts.foam.value = next.texture;
    yield;
    const [spectrum] = yield* parts.fourier.run(renderer, false, (target) => parts.press.draw(renderer, target));
    parts.spectrum.value = spectrum ?? null;
    yield;
    const [state] = yield* parts.back.run(renderer, true, (target) => parts.travel.draw(renderer, target));
    parts.state.value = state ?? null;
    yield;
    parts.show.draw(renderer, parts.view);
  }

  dispose(): void {
    if (!this.parts) return;
    const { fourier, back, press, churn, travel, show, foams, view } = this.parts;
    for (const item of [fourier, back, press, churn, travel, show, ...foams, view]) item.dispose();
    this.parts = null;
    this.rest();
  }
}

interface Parts {
  readonly fourier: Fourier;
  /** Separate, because its result is the state that the next frame reads. */
  readonly back: Fourier;
  readonly press: ScreenPass;
  readonly churn: ScreenPass;
  readonly travel: ScreenPass;
  readonly show: ScreenPass;
  readonly state: { value: Texture | null };
  readonly foam: { value: Texture | null };
  readonly spectrum: { value: Texture | null };
  readonly view: WebGLRenderTarget;
  foams: [WebGLRenderTarget, WebGLRenderTarget];
}

const make = (size: number, mipmaps = false) =>
  new WebGLRenderTarget(size, size, {
    type: HalfFloatType, minFilter: mipmaps ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter, generateMipmaps: mipmaps,
    wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false,
  });

const PLACES = /* glsl */ `
  uniform highp sampler2D uState;
  uniform sampler2D uFoam;
  uniform vec4 uRect;
  uniform int uSize;
  uniform vec2 uShift;
  uniform vec3 uHull;
  uniform vec3 uHullBefore;
  /** Power, speed, rudder. */
  uniform vec3 uThrust;
  uniform float uDelta;
  uniform float uSeconds;
  uniform bool uStill;
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;
  ${hullShader}

  bool wall(vec2 place) {
    vec2 uv = (place - uPlanRect.xy) * uPlanRect.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return false;
    float top = texture2D(uPlan, uv).r;
    return top > 0.012 && top < 0.03;
  }

  /** Place in the frame of the hull: x to port, y ahead. */
  vec2 aboard(vec2 place, vec3 hull) {
    vec2 off = place - hull.xy;
    float s = sin(hull.z);
    float c = cos(hull.z);
    return vec2(off.x * c - off.y * s, off.x * s + off.y * c);
  }

  /** How deep the hull presses the water at a place. A planing hull rides on its after half. */
  float draught(vec2 place, vec3 hull) {
    vec2 at = aboard(place, hull);
    float beam = halfBeam(at.y);
    float plane = smoothstep(4.0, 11.0, abs(uThrust.y));
    float along = mix(1.0, smoothstep(2.6, -1.5, at.y) * 1.15, plane);
    return ${DRAUGHT.toFixed(3)} * along * smoothstep(beam + 0.22, beam - 0.5, abs(at.x)) * step(0.001, beam);
  }

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }
`;

const PRESS = /* glsl */ `
  layout(location = 0) out highp vec4 oField0;
  varying vec2 vUv;
  ${PLACES}
  void main() {
    vec2 place = uRect.xy + (vUv - 0.5) * uRect.z;
    float press = draught(place, uHull);
    if (uStill) {
      // The boat has lain here for a while: the water has made room for it.
      oField0 = vec4(-press, 0.0, 0.0, 0.0);
      return;
    }
    ivec2 from = ivec2(gl_FragCoord.xy) + ivec2(uShift);
    vec2 here = any(lessThan(from, ivec2(0))) || any(greaterThanEqual(from, ivec2(uSize))) ? vec2(0.0) : texelFetch(uState, from, 0).xy;
    here.y -= 9.81 * (press + draught(place, uHullBefore)) * 0.5 * uDelta;

    vec2 at = aboard(place, uHull);
    float way = abs(uThrust.y);
    // The screw stirs the water; the noise is as coarse as its eddies.
    float screw = smoothstep(1.25, 0.1, length((at - vec2(0.0, HULL_STERN - 0.7)) * vec2(1.0, 0.62)));
    float eddy = noise(place * 1.7 + vec2(uSeconds * 2.1, -uSeconds * 1.3)) - 0.5;
    here.y += screw * eddy * (min(abs(uThrust.x), 1.2) * 1.3 + way * 0.22) * uDelta;
    // Where the bow parts the water it stands up in a ridge.
    float ridge = smoothstep(0.42, 0.0, abs(abs(at.x) - halfBeam(at.y) - 0.18)) * smoothstep(HULL_BOW + 0.2, HULL_BOW - 1.0, at.y) * smoothstep(-0.6, 1.4, at.y);
    here.y += ridge * smoothstep(1.5, 9.0, way) * 7.5 * uDelta;

    if (wall(place)) here = vec2(0.0);
    // Nothing comes back from the edge of the grid.
    vec2 edge = smoothstep(vec2(0.5), vec2(0.43), abs(vUv - 0.5));
    here *= mix(0.86, 1.0, edge.x * edge.y);
    oField0 = vec4(clamp(here, vec2(-0.9, -6.0), vec2(0.9, 6.0)), 0.0, 0.0);
  }
`;

/** Every wave goes on by itself: height and potential turn into each other with its own pace. */
const TRAVEL = /* glsl */ `
  layout(location = 0) out highp vec4 oField0;
  uniform highp sampler2D uSpectrum;
  uniform int uSize;
  uniform float uDelta;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    vec2 z = texelFetch(uSpectrum, at, 0).xy;
    vec2 m = texelFetch(uSpectrum, (ivec2(uSize) - at) % uSize, 0).xy;
    m.y = -m.y;
    vec2 height = (z + m) * 0.5;
    vec2 deep = vec2(z.y - m.y, m.x - z.x) * 0.5;
    vec2 n = vec2(at - uSize * ivec2(greaterThanEqual(at, ivec2(uSize / 2))));
    float k = length(n) * ${((2 * Math.PI) / WAKE_REACH).toFixed(7)};
    if (k == 0.0) { oField0 = vec4(0.0); return; }
    float pace = sqrt(9.81 * k + 0.000074 * k * k * k);
    float c = cos(pace * uDelta);
    float s = sin(pace * uDelta);
    float loss = exp(-(0.035 + 0.0035 * k * k) * uDelta) / float(uSize * uSize);
    vec2 h = (height * c + deep * (k / pace) * s) * loss;
    vec2 p = (deep * c - height * (pace / k) * s) * loss;
    oField0 = vec4(h.x - p.y, h.y + p.x, 0.0, 0.0);
  }
`;

/** Red is foam that has just been made, green the bubbles that stay behind. */
const CHURN = /* glsl */ `
  varying vec2 vUv;
  ${PLACES}
  void main() {
    vec2 place = uRect.xy + (vUv - 0.5) * uRect.z;
    vec2 uv = vUv + uShift / float(uSize);
    vec2 texel = vec2(1.0 / float(uSize));
    vec2 at = aboard(place, uHull);
    vec2 here = texture2D(uFoam, uv).rg;
    vec2 around = texture2D(uFoam, uv + texel * vec2(1.3, 0.4)).rg + texture2D(uFoam, uv + texel * vec2(-1.3, -0.4)).rg
      + texture2D(uFoam, uv + texel * vec2(-0.4, 1.3)).rg + texture2D(uFoam, uv + texel * vec2(0.4, -1.3)).rg;
    if (uStill || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { here = vec2(0.0); around = vec2(0.0); }
    vec2 kept = mix(here, around * 0.25, vec2(0.1, 0.05));
    float way = abs(uThrust.y);
    float push = abs(uThrust.x);
    float beam = halfBeam(at.y);
    float ragged = 0.35 + 0.9 * hash(floor(place * 4.0) + floor(uSeconds * 24.0));

    float screw = smoothstep(1.0, 0.15, length((at - vec2(0.0, HULL_STERN - 0.55)) * vec2(0.95, 0.75)));
    float corners = smoothstep(0.34, 0.05, length((vec2(abs(at.x), at.y) - vec2(halfBeam(HULL_STERN + 0.1), HULL_STERN - 0.2)) * vec2(1.0, 0.55)));
    float side = smoothstep(0.3, 0.02, abs(abs(at.x) - beam - 0.12)) * smoothstep(HULL_BOW - 0.3, HULL_BOW - 2.2, at.y) * step(HULL_STERN, at.y);
    float made = screw * (min(push, 1.0) * 0.9 + way * 0.3) + corners * smoothstep(2.0, 8.0, way) * 4.0 + side * smoothstep(3.5, 11.0, way) * 4.5;
    // Steep water breaks at its top.
    made += smoothstep(0.24, 0.55, texture2D(uState, uv).x) * smoothstep(1.5, 6.0, way) * 1.5;
    kept.r = min(1.15, kept.r * exp(-uDelta * 0.95) + made * ragged * uDelta);
    kept.g = min(1.0, kept.g * exp(-uDelta * 0.17) + kept.r * uDelta * 0.85);
    if (wall(place)) kept = vec2(0.0);
    vec2 edge = smoothstep(vec2(0.5), vec2(0.46), abs(vUv - 0.5));
    gl_FragColor = vec4(kept * mix(0.9, 1.0, edge.x * edge.y), 0.0, 1.0);
  }
`;

const SHOW = /* glsl */ `
  varying vec2 vUv;
  ${PLACES}
  /** High waves bend over before they grow into walls, so the eye gets them lower than the sum of all waves says. */
  float level(ivec2 at) {
    float height = texelFetch(uState, clamp(at, ivec2(0), ivec2(uSize - 1)), 0).x;
    return height / (1.0 + abs(height) * 1.9);
  }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float metres = uRect.z / float(uSize);
    vec2 edge = smoothstep(vec2(0.5), vec2(0.42), abs(vUv - 0.5));
    float inside = edge.x * edge.y;
    vec2 slope = vec2(level(at + ivec2(1, 0)) - level(at - ivec2(1, 0)), level(at + ivec2(0, 1)) - level(at - ivec2(0, 1))) / (2.0 * metres);
    vec2 foam = texelFetch(uFoam, at, 0).rg;
    gl_FragColor = vec4(level(at) * inside, clamp(slope, -1.6, 1.6) * inside, (foam.r + foam.g * 0.62) * inside);
  }
`;
