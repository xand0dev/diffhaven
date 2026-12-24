import { FloatType, GLSL3, HalfFloatType, NearestFilter, RGBAFormat, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../../screen.ts';

/** Floating point with full precision where the graphics card can draw into it. */
export const precise = (renderer: WebGLRenderer): typeof FloatType | typeof HalfFloatType =>
  renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;

/**
 * Fast Fourier transform on the graphics card, after Stockham. A texel holds two complex numbers. Several square
 * fields may lie side by side in one target, and a target may have several textures; all are transformed together.
 */
export class Fourier {
  readonly size: number;
  private readonly fields: number;
  private readonly textures: number;
  private readonly pass: ScreenPass;
  private readonly span = { value: 2 };
  private readonly down = { value: false };
  private readonly sign = { value: 1 };
  private readonly sources: IUniform<Texture | null>[];
  private pair: [WebGLRenderTarget, WebGLRenderTarget] | null = null;

  constructor(size: number, fields = 1, textures = 1) {
    [this.size, this.fields, this.textures] = [size, fields, textures];
    this.sources = Array.from({ length: textures }, () => ({ value: null }));
    const uniforms: Record<string, IUniform> = { uSpan: this.span, uDown: this.down, uSign: this.sign };
    this.sources.forEach((source, i) => (uniforms[`uSource${i}`] = source));
    this.pass = new ScreenPass(butterfly(textures), uniforms, { SIZE: size }, GLSL3);
  }

  /** `draw` writes the input. `inverse` goes from waves to places. The result is overwritten by the next call. */
  run(renderer: WebGLRenderer, inverse: boolean, draw: (target: WebGLRenderTarget) => void): readonly Texture[] {
    this.pair ??= [this.make(renderer), this.make(renderer)];
    let [from, to] = this.pair;
    draw(from);
    this.sign.value = inverse ? 1 : -1;
    for (const down of [false, true]) {
      this.down.value = down;
      for (let span = 2; span <= this.size; span *= 2) {
        this.span.value = span;
        this.sources.forEach((source, i) => (source.value = from.textures[i] ?? null));
        this.pass.draw(renderer, to);
        [from, to] = [to, from];
      }
    }
    return from.textures;
  }

  dispose(): void {
    for (const target of this.pair ?? []) target.dispose();
    this.pass.dispose();
  }

  private make(renderer: WebGLRenderer): WebGLRenderTarget {
    return new WebGLRenderTarget(this.size * this.fields, this.size, {
      type: precise(renderer), format: RGBAFormat, count: this.textures, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false,
    });
  }
}

const butterfly = (textures: number): string => {
  const each = (line: (i: number) => string) => Array.from({ length: textures }, (_, i) => line(i)).join('\n    ');
  return /* glsl */ `
    ${each((i) => `layout(location = ${i}) out highp vec4 oField${i};\n    uniform highp sampler2D uSource${i};`)}
    uniform int uSpan;
    uniform bool uDown;
    uniform float uSign;
    vec4 turned(vec4 pair, vec2 w) {
      return vec4(pair.x * w.x - pair.y * w.y, pair.x * w.y + pair.y * w.x, pair.z * w.x - pair.w * w.y, pair.z * w.y + pair.w * w.x);
    }
    void main() {
      ivec2 at = ivec2(gl_FragCoord.xy);
      int field = (at.x / SIZE) * SIZE;
      int index = uDown ? at.y : at.x - field;
      int half1 = uSpan / 2;
      int even = (index / uSpan) * half1 + index % half1;
      int odd = even + SIZE / 2;
      ivec2 a = uDown ? ivec2(at.x, even) : ivec2(field + even, at.y);
      ivec2 b = uDown ? ivec2(at.x, odd) : ivec2(field + odd, at.y);
      float angle = uSign * 6.283185307179586 * float(index % uSpan) / float(uSpan);
      vec2 w = vec2(cos(angle), sin(angle));
      ${each((i) => `oField${i} = texelFetch(uSource${i}, a, 0) + turned(texelFetch(uSource${i}, b, 0), w);`)}
    }
  `;
};
