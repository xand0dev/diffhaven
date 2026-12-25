import { FloatType, GLSL3, HalfFloatType, NearestFilter, RGBAFormat, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../../screen.ts';

/** Floating point with full precision where the graphics card can draw into it. */
export const precise = (renderer: WebGLRenderer): typeof FloatType | typeof HalfFloatType =>
  renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;

/**
 * Fast Fourier transform on the graphics card, after Stockham. A texel holds two complex numbers. Several square
 * fields may lie side by side in one target, and a target may have several textures; all are transformed together.
 * Four pieces are put together at a time, which reads as much as two times two and takes half the passes. A phone, which pays for the
 * pass and not for the reading, puts sixteen together.
 */
export class Fourier {
  readonly size: number;
  private readonly fields: number;
  private readonly textures: number;
  private readonly pass: ScreenPass;
  /** Length of the pieces that a pass puts together, and of how many each is made. */
  private readonly span = { value: 4 };
  private readonly ways = { value: 4 };
  private readonly down = { value: false };
  private readonly sign = { value: 1 };
  private readonly sources: IUniform<Texture | null>[];
  private readonly most: number;
  private pair: [WebGLRenderTarget, WebGLRenderTarget] | null = null;

  constructor(size: number, fields = 1, textures = 1, most: 4 | 16 = 4) {
    [this.size, this.fields, this.textures, this.most] = [size, fields, textures, most];
    this.sources = Array.from({ length: textures }, () => ({ value: null }));
    const uniforms: Record<string, IUniform> = { uSize: { value: size }, uSpan: this.span, uWays: this.ways, uDown: this.down, uSign: this.sign };
    this.sources.forEach((source, i) => (uniforms[`uSource${i}`] = source));
    this.pass = new ScreenPass(butterfly(textures), uniforms, GLSL3);
  }

  /** Passes of a whole transform, with the one that writes the input. */
  get passes(): number {
    return 1 + 2 * Math.ceil(Math.log2(this.size) / Math.log2(this.most));
  }

  /** `draw` writes the input. `inverse` goes from waves to places. Stops between two passes. The result is overwritten by the next call. */
  *run(renderer: WebGLRenderer, inverse: boolean, draw: (target: WebGLRenderTarget) => void): Generator<undefined, readonly Texture[]> {
    this.pair ??= [this.make(renderer), this.make(renderer)];
    let [from, to] = this.pair;
    draw(from);
    for (const down of [false, true]) {
      for (let done = 1; done < this.size; done *= this.ways.value) {
        yield;
        this.sign.value = inverse ? 1 : -1;
        this.down.value = down;
        this.ways.value = Math.min(this.most, this.size / done);
        this.span.value = done * this.ways.value;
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
    uniform int uSize;
    uniform int uSpan;
    uniform int uWays;
    uniform bool uDown;
    uniform float uSign;
    vec4 turned(vec4 pair, vec2 w) {
      return vec4(pair.x * w.x - pair.y * w.y, pair.x * w.y + pair.y * w.x, pair.z * w.x - pair.w * w.y, pair.z * w.y + pair.w * w.x);
    }
    void main() {
      ivec2 at = ivec2(gl_FragCoord.xy);
      int field = (at.x / uSize) * uSize;
      int index = uDown ? at.y : at.x - field;
      int piece = uSpan / uWays;
      int first = (index / uSpan) * piece + index % piece;
      float angle = uSign * 6.283185307179586 * float(index % uSpan) / float(uSpan);
      ${each((i) => `oField${i} = vec4(0.0);`)}
      for (int way = 0; way < uWays; way++) {
        int from = first + way * (uSize / uWays);
        ivec2 place = uDown ? ivec2(at.x, from) : ivec2(field + from, at.y);
        vec2 w = vec2(cos(angle * float(way)), sin(angle * float(way)));
        ${each((i) => `oField${i} += turned(texelFetch(uSource${i}, place, 0), w);`)}
      }
    }
  `;
};
