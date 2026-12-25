import {
  Color, ConstantAlphaFactor, CustomBlending, HalfFloatType, LinearFilter, OneMinusConstantAlphaFactor, RepeatWrapping, RGFormat, UnsignedByteType, Vector2, Vector3,
  WebGL3DRenderTarget, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer,
} from 'three';
import { ScreenPass } from '../../screen.ts';
import { TOOLS } from '../harbour/shading.ts';
import { SKY } from './daylight.ts';
import { HOUR } from './hours.ts';

/** Side of the cube of noise from which clouds are cut. */
const CUBE = 80;
/** For each tier: width of the picture, steps through the clouds, seconds until the wind has moved them enough for a new one. */
const EFFORT = [
  { width: 768, steps: 20, seconds: 0 }, { width: 1536, steps: 32, seconds: 0 }, { width: 2560, steps: 48, seconds: 2.5 }, { width: 4096, steps: 64, seconds: 2 },
] as const;
/** A picture is drawn in so many pieces, one in a frame, and then fades in over so many frames. */
const PIECES = 24;
const FADE = 18;

/**
 * Cumulus over warm land. A ray walks through a layer of noise and gathers the light that the sun leaves in it. The result is a
 * picture of the whole dome: `u` runs around the horizon, `v` is the root of the height. It is drawn piece by piece, so that
 * a sky with real clouds costs less than one of the mirrors, and shown when it is complete.
 */
export class Clouds {
  private readonly cube = new WebGL3DRenderTarget(CUBE, CUBE, CUBE, {
    format: RGFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false,
  });
  private readonly shown: WebGLRenderTarget;
  private readonly next: WebGLRenderTarget;
  private readonly grow: ScreenPass;
  private readonly paint: ScreenPass;
  private readonly blend: ScreenPass;
  private readonly live: Record<string, IUniform>;
  /** The hour as it was when the picture was begun: all its pieces must agree. */
  private readonly held: Record<string, IUniform> = {};
  private effort: (typeof EFFORT)[number];
  private grown = false;
  private stage = -1;
  private began = -Infinity;

  constructor(live: Record<string, IUniform>, tier: number) {
    this.live = live;
    this.effort = EFFORT[tier] ?? EFFORT[0];
    const make = () => new WebGLRenderTarget(this.effort.width, this.effort.width / 4, {
      type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, depthBuffer: false,
    });
    [this.shown, this.next] = [make(), make()];
    this.cube.texture.wrapR = RepeatWrapping;
    for (const [name, { value }] of Object.entries(live)) this.held[name] = { value: value instanceof Color || value instanceof Vector3 ? value.clone() : value as number };
    this.grow = new ScreenPass(GROW, { uSlice: { value: 0 } });
    this.paint = new ScreenPass(PAINT, { ...this.held, uCube: { value: this.cube.texture }, uSeconds: { value: 0 }, uWalk: { value: this.effort.steps } });
    this.blend = new ScreenPass(BLEND, { uSource: { value: this.next.texture }, uTexel: { value: new Vector2() } });
    Object.assign(this.blend.material, { transparent: true, blending: CustomBlending, blendSrc: ConstantAlphaFactor, blendDst: OneMinusConstantAlphaFactor });
  }

  get texture(): Texture {
    return this.shown.texture;
  }

  resize(tier: number): void {
    const effort = EFFORT[tier] ?? EFFORT[0];
    if (effort === this.effort) return;
    this.effort = effort;
    for (const target of [this.shown, this.next]) target.setSize(effort.width, effort.width / 4);
    this.give(this.paint, 'uWalk', effort.steps);
    this.stage = -1;
  }

  /** `cut` asks for the whole sky at once. */
  draw(renderer: WebGLRenderer, seconds: number, cut: boolean): void {
    if (!this.grown) {
      for (let slice = 0; slice < CUBE; slice++) {
        this.give(this.grow, 'uSlice', (slice + 0.5) / CUBE);
        this.grow.draw(renderer, this.cube, slice);
      }
      this.grown = true;
    }
    if (this.stage < 0 || cut) {
      this.hold(seconds);
      this.piece(renderer, 0, 1);
      this.fade(renderer, 1);
      this.stage = PIECES + FADE;
      return;
    }
    if (this.stage < PIECES) {
      this.piece(renderer, this.stage / PIECES, 1 / PIECES);
      this.stage++;
    } else if (this.stage < PIECES + FADE) {
      // Shares that grow like this give every frame of the fade the same weight.
      this.fade(renderer, 1 / (PIECES + FADE - this.stage));
      this.stage++;
    } else if (this.stale(seconds)) {
      this.hold(seconds);
      this.stage = 0;
    }
  }

  dispose(): void {
    for (const item of [this.cube, this.shown, this.next, this.grow, this.paint, this.blend]) item.dispose();
  }

  /** The wind has moved the clouds, or the light is not the one they were painted in. */
  private stale(seconds: number): boolean {
    const { live, held, effort, began } = this;
    if (effort.seconds > 0 && Math.abs(seconds - began) > effort.seconds) return true;
    return Object.entries(live).some(([name, { value }]) => {
      const was: unknown = held[name]?.value;
      if (value instanceof Color && was instanceof Color) return Math.abs(value.r - was.r) + Math.abs(value.g - was.g) + Math.abs(value.b - was.b) > 0.02;
      if (value instanceof Vector3 && was instanceof Vector3) return value.distanceTo(was) > 0.01;
      return typeof value === 'number' && typeof was === 'number' && Math.abs(value - was) > 0.02;
    });
  }

  private hold(seconds: number): void {
    for (const [name, { value }] of Object.entries(this.live)) {
      const uniform = this.held[name];
      if (!uniform) continue;
      if (value instanceof Color || value instanceof Vector3) (uniform.value as { copy(from: unknown): void }).copy(value);
      else uniform.value = value as number;
    }
    this.began = seconds;
    this.give(this.paint, 'uSeconds', seconds);
  }

  private piece(renderer: WebGLRenderer, from: number, share: number): void {
    const { next } = this;
    next.scissorTest = share < 1;
    next.scissor.set(Math.floor(from * next.width), 0, Math.ceil(share * next.width) + 1, next.height);
    this.paint.draw(renderer, next);
  }

  private fade(renderer: WebGLRenderer, share: number): void {
    const { material } = this.blend;
    material.blendAlpha = share;
    (material.uniforms.uTexel?.value as Vector2).set(1 / this.next.width, 1 / this.next.height);
    this.blend.draw(renderer, this.shown);
  }

  private give(pass: ScreenPass, name: string, value: number): void {
    const uniform = pass.material.uniforms[name];
    if (uniform) uniform.value = value;
  }
}

/** Red: billows for the shape of a cloud. Green: small ones for its edge. Both repeat after one cube. */
const GROW = /* glsl */ `
  uniform float uSlice;
  varying vec2 vUv;
  vec3 scattered(vec3 p, float period) {
    p = mod(p, period);
    vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yxx) * q.zyx);
  }
  /** One at the points of a grid that has been shaken, falling off between them. */
  float cells(vec3 p, float period) {
    p *= period;
    vec3 i = floor(p);
    vec3 f = fract(p);
    float near = 1.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 g = vec3(float(x), float(y), float(z));
      vec3 away = g + scattered(i + g, period) - f;
      near = min(near, dot(away, away));
    }
    return 1.0 - sqrt(near);
  }
  float smooth1(vec3 p, float period) {
    p *= period;
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float sum = 0.0;
    for (int n = 0; n < 8; n++) {
      vec3 g = vec3(float(n & 1), float((n >> 1) & 1), float((n >> 2) & 1));
      vec3 slope = scattered(i + g, period) * 2.0 - 1.0;
      vec3 weight = mix(1.0 - u, u, g);
      sum += dot(slope, f - g) * weight.x * weight.y * weight.z;
    }
    return sum;
  }
  void main() {
    vec3 p = vec3(vUv, uSlice);
    float mist = 0.0;
    float loud = 0.62;
    float period = 4.0;
    for (int i = 0; i < 4; i++) { mist += smooth1(p, period) * loud; loud *= 0.5; period *= 2.0; }
    float billow = cells(p, 4.0) * 0.625 + cells(p, 8.0) * 0.25 + cells(p, 16.0) * 0.125;
    float shape = clamp(mist * 0.9 + 0.5, 0.0, 1.0);
    // Mist where it is thin, billows where it is thick.
    shape = clamp((shape - (1.0 - billow) * 0.62) / (1.0 - (1.0 - billow) * 0.62), 0.0, 1.0);
    float edge = cells(p, 7.0) * 0.5 + cells(p, 14.0) * 0.32 + cells(p, 28.0) * 0.18;
    gl_FragColor = vec4(shape, edge, 0.0, 1.0);
  }
`;

/** Four looks between the points take the grain out of the picture. */
const BLEND = /* glsl */ `
  uniform sampler2D uSource;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    gl_FragColor = 0.25 * (texture2D(uSource, vUv + uTexel * vec2(0.8, 0.3)) + texture2D(uSource, vUv + uTexel * vec2(-0.3, 0.8))
      + texture2D(uSource, vUv + uTexel * vec2(-0.8, -0.3)) + texture2D(uSource, vUv + uTexel * vec2(0.3, -0.8)));
  }
`;

const PAINT = /* glsl */ `
  precision highp sampler3D;
  ${TOOLS}
  ${HOUR}
  ${SKY}
  uniform sampler3D uCube;
  uniform float uSeconds;
  uniform int uWalk;
  varying vec2 vUv;

  const float GLOBE = 380000.0;
  const float FOOT = 950.0;
  const float TOP = 2700.0;

  /** Metres along a ray to a shell around the globe, seen from the sea. */
  float toShell(float up, float height) {
    float b = GLOBE * up;
    return sqrt(b * b + height * (2.0 * GLOBE + height)) - b;
  }

  /** How much of the ground lies under clouds here. The field is laid so that the first view has blue behind its title and a cumulus over the town. */
  float covered(vec2 place) {
    float wide = noise2(place / 5600.0 + 6.1) * 0.6 + noise2(place / 2300.0 + 23.0) * 0.4;
    return clamp((wide - (1.0 - uClouds)) / max(uClouds, 0.05) * 1.7, 0.0, 1.0);
  }

  float density(vec3 at, float height, float cover, bool rough) {
    float share = (height - FOOT) / (TOP - FOOT);
    // A flat foot where the air grows damp, and heads that rise where there is much cloud.
    float rise = 0.24 + 0.76 * cover * cover;
    float shape = smoothstep(0.0, 0.05, share) * smoothstep(rise, rise * 0.42, share);
    float body = textureLod(uCube, at / vec3(4300.0, 3300.0, 4300.0), 0.0).r;
    float dense = clamp((body * 1.25 * shape - (1.0 - cover) * 0.72) / 0.42, 0.0, 1.0);
    if (dense <= 0.0 || !rough) return dense;
    float edge = textureLod(uCube, at / 1150.0 + vec3(uSeconds * 0.0008, 0.0, 0.0), 0.0).g;
    float fine = textureLod(uCube, at / 390.0, 0.0).g;
    float eaten = mix(1.0 - edge, edge, smoothstep(0.0, 0.25, share)) * 0.62 + (1.0 - fine) * 0.2;
    return clamp(dense - eaten * (1.0 - dense) * 0.9, 0.0, 1.0);
  }

  /** Light goes on through a drop more than it turns back. */
  float phase(float cosine, float g) {
    return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosine, 1.5) * 0.25;
  }

  void main() {
    float up = vUv.y * vUv.y;
    float around = vUv.x * 6.2831853;
    float flat1 = sqrt(max(1.0 - up * up, 0.0));
    vec3 dir = vec3(cos(around) * flat1, up, sin(around) * flat1);
    vec2 wind = vec2(9.0, -4.0) * uSeconds;

    float from = toShell(up, FOOT);
    float to = min(toShell(up, TOP), from + 9000.0);
    float stride = (to - from) / float(uWalk);
    float cosine = dot(dir, uKey);
    // Where the sun stands the sky stays open, or nothing here would lie in its light.
    float open1 = pow(max(cosine, 0.0), 5.0) * 0.45;
    vec3 sum = vec3(0.0);
    float through = 1.0;
    float far = 0.0;
    float weight = 0.0;
    // A grain that four neighbours average away. See Jimenez, "Next Generation Post Processing in Call of Duty".
    float t = from + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    const float THICK = 0.012;
    for (int i = 0; i < 64; i++) {
      if (i >= uWalk || through < 0.02) break;
      vec3 at = dir * t;
      float height = at.y + t * t * flat1 * flat1 / (2.0 * GLOBE);
      at.xz += wind;
      float cover = covered(at.xz) - open1;
      if (cover > 0.02) {
        float dense = density(at, height, cover, true);
        if (dense > 0.004) {
          // How much cloud lies between here and the sun.
          float shade = 0.0;
          float reach = 55.0;
          float before = 0.0;
          for (int k = 0; k < 5; k++) {
            vec3 on = at + uKey * reach;
            shade += density(on, height + uKey.y * reach, covered(on.xz) - open1, k < 2) * (reach - before);
            before = reach;
            reach *= 2.05;
          }
          float share = clamp((height - FOOT) / (TOP - FOOT), 0.0, 1.0);
          float depth = shade * THICK;
          // Light that has been thrown from drop to drop reaches deeper and forgets where it came from.
          float sun = 0.0;
          float loud = 1.0;
          float thin = 1.0;
          float g = 0.62;
          for (int n = 0; n < 3; n++) {
            sun += loud * exp(-depth * thin) * (phase(cosine, g) * 0.75 + phase(cosine, -0.2) * 0.45);
            loud *= 0.62;
            thin *= 0.3;
            g *= 0.5;
          }
          float powder = 1.0 - 0.55 * exp(-dense * 9.0);
          vec3 light = uLight * uCloud * sun * powder * 2.2;
          light += uCloud * mix(uAbove * 0.85 + uBelow * 0.8, uAbove * 1.2 + uLow * 0.16, share) * mix(0.85, 1.0, share);
          float gone = 1.0 - exp(-dense * THICK * stride * 2.2);
          sum += light * gone * through;
          far += t * gone * through;
          weight += gone * through;
          through *= 1.0 - gone;
        }
      }
      t += stride;
    }
    float cover = 1.0 - through;
    if (weight > 0.0) {
      // Far clouds take the colour of the air before them.
      float air = 1.0 - exp(-pow(far / weight / 24000.0, 1.3));
      sum = mix(sum, skyColor(dir) * cover, air);
    }
    // Ice, very high and very thin.
    vec2 sheet = dir.xz / (up + 0.13) * 1.1 + wind * 0.00003;
    float comb = noise2(sheet * vec2(0.9, 5.2) + noise2(sheet * 0.8) * 2.6) * 0.6 + noise2(sheet * vec2(2.4, 13.0) + 5.0) * 0.4;
    float ice = smoothstep(0.42, 0.95, comb) * smoothstep(0.36, 0.7, noise2(sheet * 0.55 + 7.0)) * smoothstep(0.03, 0.2, up) * 0.42;
    vec3 icy = (uLight * (0.3 + phase(cosine, 0.6) * 0.5) + uAbove * 0.6) * uCloud;
    sum += icy * ice * through;
    through *= 1.0 - ice;
    float low = smoothstep(0.0, 0.006, up);
    gl_FragColor = vec4(sum * low, (1.0 - through) * low);
  }
`;
