import {
  DepthTexture, HalfFloatType, LinearFilter, RGBAFormat, UnsignedByteType, Vector2, WebGLRenderTarget,
  type Camera, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import { Passage, type Front } from './passage.ts';
import type { Quality } from './quality.ts';
import { forgetSamples, ScreenPass } from './screen.ts';

/** How the light of a scene becomes a picture. Themes give the values, see `ThemeInstance.exposure`. */
export interface Exposure {
  readonly brightness: number;
  /** Share of the light that spreads into the air around it. */
  readonly glow: number;
  readonly vignette: number;
  /** From 0, light as it is, to 1: dark things darker and bright ones brighter, the way a print is made. */
  readonly contrast: number;
  /** Colour of the deepest shadows, linear. */
  readonly shadows: readonly [number, number, number];
}

/** How often the picture is halved for its glow, by the first halving that is kept. */
const LEVELS = [0, 6, 5] as const;
/** Side of each picture while a city is drawn in two looks at once, as a share of the usual one: two of them cost as much as one before. */
const PASSING = 0.7;
/** How much of the sharpness that leaves no halos is used. */
const SHARP = '0.6';

const SHRINK = /* glsl */ `
  uniform sampler2D uSource;
  uniform vec2 uTexel;
  varying vec2 vUv;
  vec3 at(vec2 shift) { return min(texture2D(uSource, vUv + shift * uTexel).rgb, vec3(24.0)); }
  void main() {
    vec3 sum = at(vec2(0.0)) * 4.0 + at(vec2(-1.0)) + at(vec2(1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0));
    gl_FragColor = vec4(sum / 8.0, 1.0);
  }
`;

const SPREAD = /* glsl */ `
  uniform sampler2D uSource;
  uniform sampler2D uBase;
  uniform vec2 uTexel;
  varying vec2 vUv;
  vec3 at(vec2 shift) { return texture2D(uSource, vUv + shift * uTexel).rgb; }
  void main() {
    vec3 sum = at(vec2(-1.0, 0.0)) + at(vec2(1.0, 0.0)) + at(vec2(0.0, -1.0)) + at(vec2(0.0, 1.0));
    sum += (at(vec2(-0.5)) + at(vec2(0.5)) + at(vec2(0.5, -0.5)) + at(vec2(-0.5, 0.5))) * 2.0;
    gl_FragColor = vec4(mix(texture2D(uBase, vUv).rgb, sum / 12.0, 0.62), 1.0);
  }
`;

const DEVELOP = /* glsl */ `
  uniform sampler2D uSource;
  /** Size of the drawn picture, and how many of its pixels lie along one pixel of the canvas. */
  uniform vec2 uSize;
  uniform float uDense;
  uniform sampler2D uSpread;
  uniform float uGlow;
  uniform float uBrightness;
  uniform float uVignette;
  uniform float uContrast;
  uniform float uSeconds;
  uniform vec3 uShadows;
  uniform float uAspect;
  varying vec2 vUv;

  /** Keeps the hue of lamps: colours below the shoulder stay as they are, above it they roll off towards white. */
  vec3 film(vec3 color) {
    const float start = 0.68;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < start) return color;
    float room = 1.0 - start;
    float rolled = 1.0 - room * room / (peak + room - start);
    color *= rolled / peak;
    float pale = 1.0 - 1.0 / (0.16 * (peak - rolled) + 1.0);
    return mix(color, vec3(rolled), pale);
  }

  /** Light between 0 and 1, so that one lamp does not outweigh everything around it. */
  vec3 tame(vec3 color) { return color / (1.0 + max(color.r, max(color.g, color.b))); }
  vec3 wild(vec3 color) { return color / max(1.0 - max(color.r, max(color.g, color.b)), 1e-3); }
  vec3 at(vec2 uv) { return tame(max(texture2D(uSource, uv).rgb, 0.0)); }

  /** Catmull and Rom's curve through sixteen pixels, read in five places. A browser would draw a straight line through four. */
  vec3 enlarged() {
    vec2 place = vUv * uSize;
    vec2 middle = floor(place - 0.5) + 0.5;
    vec2 f = place - middle;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = 1.0 - w0 - w3;
    vec2 near = (middle - 1.0) / uSize;
    vec2 far = (middle + 2.0) / uSize;
    vec2 mid = (middle + (w12 - w1) / w12) / uSize;
    vec4 sum = vec4(at(mid), 1.0) * w12.x * w12.y;
    sum += vec4(at(vec2(mid.x, near.y)), 1.0) * w12.x * w0.y + vec4(at(vec2(mid.x, far.y)), 1.0) * w12.x * w3.y;
    sum += vec4(at(vec2(near.x, mid.y)), 1.0) * w0.x * w12.y + vec4(at(vec2(far.x, mid.y)), 1.0) * w3.x * w12.y;
    return sum.rgb / sum.a;
  }

  /** The drawn picture at one pixel of the canvas, with its edges restored. After the sharpening of AMD FidelityFX Super Resolution 1. */
  vec3 seen() {
    vec2 texel = 1.0 / uSize;
    vec2 reach = texel * max(1.0, uDense);
    vec3 n = at(vUv + vec2(0.0, reach.y)), s = at(vUv - vec2(0.0, reach.y)), e = at(vUv + vec2(reach.x, 0.0)), w = at(vUv - vec2(reach.x, 0.0));
    vec3 low = min(min(n, s), min(e, w)), high = max(max(n, s), max(e, w));
    vec3 c;
    if (uDense < 0.99) {
      c = clamp(enlarged(), min(low, at(vUv)), max(high, at(vUv)));
    } else if (uDense > 1.01) {
      vec2 quarter = texel * uDense * 0.25;
      c = 0.25 * (at(vUv + quarter) + at(vUv - quarter) + at(vUv + vec2(quarter.x, -quarter.y)) + at(vUv + vec2(-quarter.x, quarter.y)));
    } else {
      c = at(vUv);
    }
    vec3 room = max(-low / (4.0 * high + 1e-4), (1.0 - high) / (4.0 * low - 4.0));
    float lobe = max(-0.1875, min(max(room.r, max(room.g, room.b)), 0.0)) * SHARP;
    // A single bright or dark pixel is glitter, not an edge.
    const vec3 LUMA = vec3(0.3, 0.6, 0.1);
    float span = max(dot(max(high, c) - min(low, c), LUMA), 1e-4);
    lobe *= 1.0 - 0.8 * clamp(abs(dot(0.25 * (n + s + e + w) - c, LUMA)) / span, 0.0, 1.0);
    return wild(clamp((c + lobe * (n + s + e + w)) / (1.0 + 4.0 * lobe), 0.0, 1.0));
  }

  void main() {
    vec3 color = seen();
    if (uGlow > 0.0) color = mix(color, texture2D(uSpread, vUv).rgb, uGlow);
    vec2 off = (vUv - 0.5) * vec2(min(uAspect, 1.6), 1.0);
    color *= uBrightness * mix(1.0, smoothstep(1.15, 0.2, length(off)), uVignette);
    color = film(max(color, 0.0) + uShadows);
    vec3 encoded = mix(color * 12.92, 1.055 * pow(max(color, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
    encoded = mix(encoded, encoded * encoded * (3.0 - 2.0 * encoded), uContrast);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uSeconds) * 61.0, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(encoded + grain * 0.014 * (1.0 - encoded), 1.0);
  }
`;

/** Draws a scene in linear light, lets bright things glow, and develops the result onto the canvas. */
export class Picture {
  private readonly renderer: WebGLRenderer;
  private readonly type: typeof HalfFloatType | typeof UnsignedByteType;
  private target: WebGLRenderTarget;
  private small: WebGLRenderTarget[] = [];
  private wide: WebGLRenderTarget[] = [];
  private glow: Quality['glow'] = 1;
  private samples = 0;
  /** The old look, the new look, and what both of them make. */
  private pair: readonly [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private easel: WebGLRenderTarget | null = null;
  private readonly passage = new Passage();
  private readonly shrink = new ScreenPass(SHRINK, { uSource: { value: null }, uTexel: { value: new Vector2() } });
  private readonly spread = new ScreenPass(SPREAD, { uSource: { value: null }, uBase: { value: null }, uTexel: { value: new Vector2() } });
  private readonly develop = new ScreenPass(DEVELOP, {
    uSize: { value: new Vector2(1, 1) }, uDense: { value: 1 },
    uSource: { value: null }, uSpread: { value: null }, uGlow: { value: 0 }, uBrightness: { value: 1 }, uVignette: { value: 0 }, uContrast: { value: 0 },
    uSeconds: { value: 0 }, uShadows: { value: [0, 0, 0] }, uAspect: { value: 1 },
  }, null, { SHARP });

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    const wide = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = wide ? HalfFloatType : UnsignedByteType;
    this.target = this.make(1, 1, 0);
  }

  /** What scenes are drawn into. A new one after every `resize`. */
  get canvas(): WebGLRenderTarget {
    return this.target;
  }

  /** A few pixels of the same kind as the picture. A shader that has been drawn here is ready to be seen. */
  get sketch(): WebGLRenderTarget {
    return (this.easel ??= this.make(8, 8, this.samples));
  }

  /** Sizes in drawn pixels. The canvas may have more or fewer of them. */
  resize(width: number, height: number, quality: Quality): void {
    this.release();
    this.glow = quality.glow;
    if (quality.samples !== this.samples) {
      this.easel?.dispose();
      this.easel = null;
    }
    this.samples = quality.samples;
    this.target = this.make(width, height, quality.samples);
    if (this.glow === 0) return;
    for (let i: number = this.glow; i <= LEVELS[this.glow]; i++) {
      const [w, h] = [Math.max(2, width >> i), Math.max(2, height >> i)];
      this.small.push(this.make(w, h));
      if (i < LEVELS[this.glow]) this.wide.push(this.make(w, h));
    }
  }

  render(scene: Scene, camera: Camera, exposure: Exposure, seconds: number): void {
    if (this.pair) this.part();
    this.take(this.target, scene, camera);
    this.finish(this.target, exposure, seconds);
  }

  /** The same with two looks and the edge between them. `turn` puts one of them before the camera. */
  renderBoth(scene: Scene, camera: PerspectiveCamera, front: Front, exposure: Exposure, seconds: number, turn: (side: 0 | 1, canvas: WebGLRenderTarget) => void): void {
    const [width, height] = [this.target.width, this.target.height].map((side) => Math.max(1, Math.round(side * PASSING))) as [number, number];
    this.pair ??= [this.make(width, height, this.samples, true), this.make(width, height, this.samples, true), this.make(width, height)];
    const [before, after, both] = this.pair;
    for (const side of [0, 1] as const) {
      const target = side ? after : before;
      turn(side, target);
      this.take(target, scene, camera);
    }
    this.passage.draw(this.renderer, camera, [before, after], front, both);
    this.finish(both, exposure, seconds);
  }

  private take(target: WebGLRenderTarget, scene: Scene, camera: Camera): void {
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    forgetSamples(this.renderer, target);
  }

  private finish(target: WebGLRenderTarget, exposure: Exposure, seconds: number): void {
    const { renderer } = this;
    const uniforms = this.develop.material.uniforms as Record<string, { value: unknown }>;
    const set = (name: string, value: unknown) => {
      const uniform = uniforms[name];
      if (uniform) uniform.value = value;
    };
    set('uSource', target.texture);
    set('uSpread', this.glow ? this.scatter(target) : null);
    set('uGlow', this.glow ? exposure.glow : 0);
    set('uBrightness', exposure.brightness);
    set('uVignette', exposure.vignette);
    set('uContrast', exposure.contrast);
    set('uShadows', exposure.shadows);
    set('uSeconds', seconds);
    set('uAspect', target.width / target.height);
    set('uDense', target.width / renderer.domElement.width);
    (uniforms.uSize?.value as Vector2).set(target.width, target.height);
    this.develop.draw(renderer, null);
  }

  dispose(): void {
    this.release();
    this.easel?.dispose();
    for (const pass of [this.passage, this.shrink, this.spread, this.develop]) pass.dispose();
  }

  /** Halves the picture again and again, then adds the copies up from the smallest. */
  private scatter(picture: WebGLRenderTarget): Texture {
    let from = picture;
    for (const to of this.small) {
      this.pass(this.shrink, from, to);
      from = to;
    }
    for (let i = this.wide.length - 1; i >= 0; i--) {
      const [to, base] = [this.wide[i], this.small[i]];
      if (!to || !base) continue;
      const uniform = this.spread.material.uniforms.uBase;
      if (uniform) uniform.value = base.texture;
      this.pass(this.spread, from, to);
      from = to;
    }
    return from.texture;
  }

  private pass(pass: ScreenPass, from: WebGLRenderTarget, to: WebGLRenderTarget): void {
    const { uSource, uTexel } = pass.material.uniforms;
    if (uSource) uSource.value = from.texture;
    // From a picture four times as wide the same pixels are read twice as far apart, each between four.
    const apart = Math.max(1, Math.round(from.width / to.width / 2));
    (uTexel?.value as Vector2).set(apart / from.width, apart / from.height);
    pass.draw(this.renderer, to);
  }

  private make(width: number, height: number, samples?: number, deep = false): WebGLRenderTarget {
    const depthBuffer = samples !== undefined;
    return new WebGLRenderTarget(width, height, {
      type: this.type, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer, samples: samples ?? 0,
      // Only where somebody reads it is the depth put together from its samples.
      resolveDepthBuffer: deep,
      ...(deep ? { depthTexture: new DepthTexture(width, height) } : {}),
    });
  }

  private part(): void {
    for (const target of this.pair ?? []) target.dispose();
    this.pair = null;
  }

  private release(): void {
    this.part();
    for (const target of [this.target, ...this.small, ...this.wide]) target.dispose();
    this.small = [];
    this.wide = [];
  }
}
