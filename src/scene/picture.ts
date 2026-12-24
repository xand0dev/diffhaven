import {
  HalfFloatType, LinearFilter, RGBAFormat, UnsignedByteType, Vector2, WebGLRenderTarget,
  type Camera, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { Quality } from './quality.ts';
import { ScreenPass } from './screen.ts';

/** How the light of a scene becomes a picture. Themes give the values, see `ThemeInstance.exposure`. */
export interface Exposure {
  readonly brightness: number;
  /** Share of the light that spreads into the air around it. */
  readonly glow: number;
  readonly vignette: number;
  /** Colour of the deepest shadows, linear. */
  readonly shadows: readonly [number, number, number];
}

const LEVELS = 6;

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
  uniform sampler2D uSpread;
  uniform float uGlow;
  uniform float uBrightness;
  uniform float uVignette;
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

  void main() {
    vec3 color = texture2D(uSource, vUv).rgb;
    if (uGlow > 0.0) color = mix(color, texture2D(uSpread, vUv).rgb, uGlow);
    vec2 off = (vUv - 0.5) * vec2(min(uAspect, 1.6), 1.0);
    color *= uBrightness * mix(1.0, smoothstep(1.15, 0.2, length(off)), uVignette);
    color = film(max(color, 0.0) + uShadows);
    vec3 encoded = mix(color * 12.92, 1.055 * pow(max(color, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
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
  private glows = true;
  private readonly shrink = new ScreenPass(SHRINK, { uSource: { value: null }, uTexel: { value: new Vector2() } });
  private readonly spread = new ScreenPass(SPREAD, { uSource: { value: null }, uBase: { value: null }, uTexel: { value: new Vector2() } });
  private readonly develop = new ScreenPass(DEVELOP, {
    uSource: { value: null }, uSpread: { value: null }, uGlow: { value: 0 }, uBrightness: { value: 1 }, uVignette: { value: 0 },
    uSeconds: { value: 0 }, uShadows: { value: [0, 0, 0] }, uAspect: { value: 1 },
  });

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

  /** Sizes in device pixels. */
  resize(width: number, height: number, quality: Quality): void {
    this.release();
    this.glows = quality.glow;
    this.target = this.make(width, height, quality.samples);
    if (!this.glows) return;
    for (let i = 1; i <= LEVELS; i++) {
      const [w, h] = [Math.max(2, width >> i), Math.max(2, height >> i)];
      this.small.push(this.make(w, h));
      if (i < LEVELS) this.wide.push(this.make(w, h));
    }
  }

  render(scene: Scene, camera: Camera, exposure: Exposure, seconds: number): void {
    const { renderer, target } = this;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    const uniforms = this.develop.material.uniforms as Record<string, { value: unknown }>;
    const set = (name: string, value: unknown) => {
      const uniform = uniforms[name];
      if (uniform) uniform.value = value;
    };
    set('uSource', target.texture);
    set('uSpread', this.glows ? this.scatter() : null);
    set('uGlow', this.glows ? exposure.glow : 0);
    set('uBrightness', exposure.brightness);
    set('uVignette', exposure.vignette);
    set('uShadows', exposure.shadows);
    set('uSeconds', seconds);
    set('uAspect', target.width / target.height);
    this.develop.draw(renderer, null);
  }

  dispose(): void {
    this.release();
    for (const pass of [this.shrink, this.spread, this.develop]) pass.dispose();
  }

  /** Halves the picture again and again, then adds the copies up from the smallest. */
  private scatter(): Texture {
    let from = this.target;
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
    (uTexel?.value as Vector2).set(1 / from.width, 1 / from.height);
    pass.draw(this.renderer, to);
  }

  private make(width: number, height: number, samples?: number): WebGLRenderTarget {
    const depthBuffer = samples !== undefined;
    return new WebGLRenderTarget(width, height, {
      type: this.type, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer, samples: samples ?? 0,
    });
  }

  private release(): void {
    for (const target of [this.target, ...this.small, ...this.wide]) target.dispose();
    this.small = [];
    this.wide = [];
  }
}
