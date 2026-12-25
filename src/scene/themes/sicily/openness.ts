import { LinearFilter, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../../screen.ts';
import { SUNLIT } from './shadows.ts';

/** Heights above the sea, in metres, at which the sky is measured. */
const LEVELS = [2, 5.5, 10.5, 18] as const;
const PLAN_HEIGHT = 60;

/**
 * How much sky a place in the city sees, and how much sunlit ground lies around it. Both are drawn from the plan into small
 * pictures: the first once for a city, the second when the sun has moved. They make an alley cool and a square bright.
 */
export class Openness {
  readonly uniforms: { readonly uOpen: IUniform<Texture>; readonly uSunny: IUniform<Texture> };
  private readonly sky: WebGLRenderTarget;
  private readonly ground: WebGLRenderTarget;
  private readonly look: ScreenPass;
  private readonly gather: ScreenPass;
  private known = false;

  constructor(shared: Record<string, IUniform>, weak: boolean) {
    const make = (size: number) => new WebGLRenderTarget(size, size, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.sky = make(weak ? 256 : 512);
    this.ground = make(weak ? 128 : 256);
    this.look = new ScreenPass(LOOK, shared);
    this.gather = new ScreenPass(GATHER, shared);
    this.uniforms = { uOpen: { value: this.sky.texture }, uSunny: { value: this.ground.texture } };
  }

  draw(renderer: WebGLRenderer, moved: boolean): void {
    if (!this.known) this.look.draw(renderer, this.sky);
    this.known = true;
    if (moved) this.gather.draw(renderer, this.ground);
  }

  dispose(): void {
    for (const item of [this.sky, this.ground, this.look, this.gather]) item.dispose();
  }
}

const LOOK = /* glsl */ `
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;
  varying vec2 vUv;
  void main() {
    vec2 place = vUv / uPlanRect.zw + uPlanRect.xy;
    const vec4 LEVELS = vec4(${LEVELS.map((level) => level.toFixed(1)).join(', ')});
    vec4 seen = vec4(0.0);
    const int WAYS = 14;
    for (int i = 0; i < WAYS; i++) {
      float angle = (float(i) + 0.5) / float(WAYS) * 6.2831853;
      vec2 way = vec2(cos(angle), sin(angle));
      vec4 steep = vec4(0.0);
      float reach = 0.9;
      for (int k = 0; k < 11; k++) {
        float top = texture2D(uPlan, (place + way * reach - uPlanRect.xy) * uPlanRect.zw).r * ${PLAN_HEIGHT}.0;
        steep = max(steep, (top - LEVELS) / reach);
        reach *= 1.42;
      }
      // The share of the sky above a horizon that is this steep, weighted for a surface that looks up.
      seen += 1.0 / (1.0 + steep * steep);
    }
    gl_FragColor = seen / float(WAYS);
  }
`;

const GATHER = /* glsl */ `
  uniform vec3 uKey;
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;
  varying vec2 vUv;
  ${SUNLIT}
  void main() {
    vec2 place = vUv / uPlanRect.zw + uPlanRect.xy;
    float sum = 0.0;
    float weights = 0.0;
    for (int i = 0; i < 28; i++) {
      float out2 = sqrt((float(i) + 0.5) / 28.0);
      float angle = float(i) * 2.399963;
      vec2 at = place + vec2(cos(angle), sin(angle)) * out2 * 9.0;
      float top = texture2D(uPlan, (at - uPlanRect.xy) * uPlanRect.zw).r * ${PLAN_HEIGHT}.0;
      if (top < 0.7 || top > 4.0) continue;
      float weight = 1.2 - out2;
      sum += sunlit(vec3(at.x, 1.5, at.y), vec3(0.0, 1.0, 0.0)) * weight;
      weights += weight;
    }
    gl_FragColor = vec4(weights > 0.0 ? sum / weights : 0.0);
  }
`;

/** `float openness(vec3 world, vec3 normal)` and `float sunnyAround(vec3 world, vec3 normal)`, both from 0 to 1. */
export const OPEN = /* glsl */ `
  uniform sampler2D uOpen;
  uniform sampler2D uSunny;
  uniform vec4 uPlanRect;
  float openness(vec3 world, vec3 normal) {
    vec2 uv = (world.xz + normal.xz * 0.9 - uPlanRect.xy) * uPlanRect.zw;
    if (min(uv.x, uv.y) <= 0.0 || max(uv.x, uv.y) >= 1.0) return 1.0;
    vec4 seen = textureLod(uOpen, uv, 0.0);
    float h = world.y;
    float low = mix(seen.x, seen.y, clamp((h - ${LEVELS[0].toFixed(1)}) / ${(LEVELS[1] - LEVELS[0]).toFixed(1)}, 0.0, 1.0));
    float high = mix(seen.z, seen.w, clamp((h - ${LEVELS[2].toFixed(1)}) / ${(LEVELS[3] - LEVELS[2]).toFixed(1)}, 0.0, 1.0));
    float share = mix(low, high, clamp((h - ${LEVELS[1].toFixed(1)}) / ${(LEVELS[2] - LEVELS[1]).toFixed(1)}, 0.0, 1.0));
    return mix(share, 1.0, smoothstep(${LEVELS[3].toFixed(1)}, 40.0, h));
  }
  float sunnyAround(vec3 world, vec3 normal) {
    vec2 uv = (world.xz + normal.xz * 3.0 - uPlanRect.xy) * uPlanRect.zw;
    return min(uv.x, uv.y) <= 0.0 || max(uv.x, uv.y) >= 1.0 ? 0.6 : textureLod(uSunny, uv, 0.0).r;
  }
`;
