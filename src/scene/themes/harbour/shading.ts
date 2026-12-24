import { DataTexture, Vector4, type IUniform } from 'three';
import { GLOW, ink } from './palette.ts';

/** Values every material of the theme shares. Changing one here changes the whole harbour. */
export interface SharedUniforms {
  [name: string]: IUniform;
  uTime: IUniform<number>;
  uHaze: IUniform<number>;
  uPlan: IUniform<DataTexture>;
  uPlanRect: IUniform<Vector4>;
  uSteps: IUniform<number>;
}

const vec = (v: { x: number; y: number; z: number }) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

/** Air, sky and the final grade. One light for everything, so nothing looks pasted in. */
export const AIR = /* glsl */ `
  uniform float uTime;
  uniform float uHaze;

  float hash1(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x),
      mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  vec3 skyColor(vec3 dir) {
    float up = max(dir.y, 0.0);
    vec2 flat2 = normalize(dir.xz + vec2(1e-5));
    float toGlow = dot(flat2, ${vec(GLOW)}.xz) * 0.5 + 0.5;
    float glow = pow(toGlow, 3.0);
    vec3 zenith = ${ink('graphite', 1.9)};
    vec3 middle = ${ink('blue', 1.05)};
    vec3 low = ${ink('mist')} * mix(0.17, 0.44, glow);
    vec3 color = mix(low, middle, smoothstep(0.0, 0.2, up));
    color = mix(color, zenith, smoothstep(0.1, 0.62, up));
    float band = exp(-up * 24.0) * pow(toGlow, 7.0);
    color += ${ink('horizon')} * band * 0.62;
    return color;
  }

  /** Distance turns things pale and quiet, and more so close to the water. */
  vec3 throughAir(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1e-3);
    float amount = 1.0 - exp(-pow(distance * uHaze, 1.4));
    amount *= mix(1.0, 0.7, smoothstep(4.0, 70.0, world.y));
    vec3 air = skyColor(vec3(dir.x, abs(dir.y) * 0.25 + 0.012, dir.z));
    return mix(color, air, amount);
  }

  /** Soft light of an overcast dome with a brighter side towards the coming sun. */
  vec3 domeLight(vec3 normal) {
    vec3 above = ${ink('mist')} * 0.36;
    vec3 below = ${ink('blue')} * 0.42;
    vec3 light = mix(below, above, normal.y * 0.5 + 0.5);
    float side = max(dot(normal, ${vec(GLOW)}), 0.0);
    return light + ${ink('horizon')} * side * 0.3;
  }

  vec4 graded(vec3 color) {
    color = max(color, 0.0);
    color = color * (1.0 + color * 0.12) / (1.0 + color * 0.42);
    vec3 encoded = mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    return vec4(encoded + grain / 255.0, 1.0);
  }
`;

/**
 * Reflections without a second scene pass. The plan is stored as a height map; a mirrored ray walks over it.
 * Red holds the height, green the share of lit windows, blue the lamps, alpha a seed.
 */
export const MIRROR = /* glsl */ `
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;
  uniform int uSteps;
  const float PLAN_HEIGHT = 60.0;

  vec3 mirrored(vec3 from, vec3 dir) {
    vec3 color = skyColor(dir);
    if (uSteps == 0) return color;
    float reach = 1.4;
    float grow = pow(150.0 / reach, 1.0 / float(uSteps));
    // Upright threads instead of grain hide the gaps between steps.
    float shift = noise2(gl_FragCoord.xy * vec2(0.42, 0.05)) * 0.2 + 0.9;
    vec3 lamps = vec3(0.0);
    float before = 0.0;
    for (int i = 0; i < 32; i++) {
      if (i >= uSteps) break;
      vec3 at = from + dir * reach * shift;
      vec2 uv = (at.xz - uPlanRect.xy) * uPlanRect.zw;
      if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
        vec4 plan = texture2D(uPlan, uv);
        lamps += ${ink('lamp')} * 0.42 * plan.b * smoothstep(1.8, 4.6, at.y) * (1.0 - smoothstep(4.8, 8.6, at.y));
        float top = plan.r * PLAN_HEIGHT;
        if (at.y < top && top > from.y + 0.5) {
          // The ray went in somewhere between the last two steps; halving finds the wall itself.
          float outside = before;
          float inside = reach * shift;
          for (int k = 0; k < 5; k++) {
            float middle = (outside + inside) * 0.5;
            vec3 probe = from + dir * middle;
            vec4 cell = texture2D(uPlan, (probe.xz - uPlanRect.xy) * uPlanRect.zw);
            if (probe.y < cell.r * PLAN_HEIGHT && cell.r * PLAN_HEIGHT > from.y + 0.5) {
              inside = middle;
              plan = cell;
            } else {
              outside = middle;
            }
          }
          at = from + dir * inside;
          // Windows melt into upright strokes; the ripples break them up.
          float stroke = noise2(vec2((at.x + at.z) * 1.3 + plan.a * 40.0, at.y * 0.16));
          float lit = smoothstep(0.62 - plan.g * 0.5, 0.95 - plan.g * 0.4, stroke);
          vec3 wall = ${ink('blue')} * 0.42 + ${ink('amber')} * lit * 0.6;
          wall = mix(wall, skyColor(vec3(dir.x, 0.02, dir.z)), 1.0 - exp(-reach * uHaze * 1.2));
          // Roof lines dissolve, so that the ripples never draw a hard broken edge.
          float roof = plan.r * PLAN_HEIGHT;
          return mix(color, wall, smoothstep(0.0, clamp((roof - 3.0) * 0.3, 0.05, 4.0), roof - at.y)) + lamps;
        }
      }
      before = reach * shift;
      reach *= grow;
    }
    return color + lamps;
  }
`;
