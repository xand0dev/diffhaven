import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../../screen.ts';

const SIDE = 512;

/** A tile of foam, drawn once: red holds torn lace, green the small bubbles in it. */
export class FoamTile {
  private readonly target = new WebGLRenderTarget(SIDE, SIDE, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    generateMipmaps: true, depthBuffer: false,
  });
  private drawn = false;

  get texture(): Texture {
    return this.target.texture;
  }

  draw(renderer: WebGLRenderer): void {
    if (this.drawn) return;
    this.drawn = true;
    this.target.texture.anisotropy = 8;
    const pass = new ScreenPass(FRAGMENT, {});
    pass.draw(renderer, this.target);
    pass.dispose();
  }

  dispose(): void {
    this.target.dispose();
  }
}

const FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  vec2 spot(vec2 cell, float period) {
    vec3 q = fract(vec3(mod(cell, period).xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  /** Distance to the wall between two bubbles, and to the middle of the nearest one. The pattern repeats after \`period\`. */
  vec2 bubbles(vec2 p, float period) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 nearest = vec2(8.0);
    vec2 to = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 off = vec2(x, y) + spot(cell + vec2(x, y), period) - f;
      float d = dot(off, off);
      if (d < nearest.x) { nearest.x = d; to = off; }
    }
    float wall = 8.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 off = vec2(x, y) + spot(cell + vec2(x, y), period) - f;
      vec2 between = off - to;
      if (dot(between, between) > 1e-4) wall = min(wall, dot(0.5 * (to + off), normalize(between)));
    }
    return vec2(wall, sqrt(nearest.x));
  }
  float soft(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(spot(i, period).x, spot(i + vec2(1.0, 0.0), period).x, f.x), mix(spot(i + vec2(0.0, 1.0), period).x, spot(i + 1.0, period).x, f.x), f.y);
  }
  void main() {
    vec2 bend = vec2(soft(vUv * 9.0, 9.0) + soft(vUv * 21.0, 21.0) * 0.5, soft(vUv * 9.0 + 4.0, 9.0) + soft(vUv * 21.0 + 7.0, 21.0) * 0.5) * 0.055;
    vec2 at = vUv + bend;
    float large = bubbles(at * 7.0, 7.0).x;
    float middle = bubbles(at * 17.0 + 3.0, 17.0).x;
    float small = bubbles(at * 43.0, 43.0).x;
    // Holes of all sizes in a sheet; what is left between them is lace.
    float lace = 1.0 - smoothstep(0.0, 0.42, large) * 0.55 - smoothstep(0.0, 0.4, middle) * 0.32 - smoothstep(0.0, 0.4, small) * 0.16;
    lace += (soft(vUv * 13.0, 13.0) - 0.5) * 0.35;
    vec2 froth = bubbles(vUv * 83.0, 83.0);
    float grain = (1.0 - smoothstep(0.02, 0.2, froth.x)) * 0.6 + smoothstep(0.5, 0.1, froth.y) * 0.4;
    gl_FragColor = vec4(clamp(lace, 0.0, 1.0), grain, 0.0, 1.0);
  }
`;
