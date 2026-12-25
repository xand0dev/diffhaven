import type { DataTexture, IUniform, Matrix4, Texture, Vector3, Vector4 } from 'three';
import { MOOD } from './moods.ts';
import { ink } from './palette.ts';

/** Values every material of the theme shares. Changing one here changes the whole harbour. */
export interface SharedUniforms {
  [name: string]: IUniform;
  uTime: IUniform<number>;
  uHaze: IUniform<number>;
  uPlan: IUniform<DataTexture>;
  uPlanRect: IUniform<Vector4>;
  uSteps: IUniform<number>;
  /** Northern light and clouds over the whole dome. */
  uHeaven: IUniform<Texture | null>;
  /** The lantern of the boat, and whether it burns. */
  uBoat: IUniform<Vector4>;
  /** Where its headlight points. */
  uBeam: IUniform<Vector3>;
  /** From the frame of the boat to the world and back, and whether there is a boat. */
  uAfloat: IUniform<Matrix4>;
  uAboard: IUniform<Matrix4>;
  uAboardOn: IUniform<number>;
  /** What is seen around the boat, and whether anybody has looked. */
  uAround: IUniform<Texture | null>;
  uAroundOn: IUniform<number>;
}

/** Noise, relief and stone, whatever the light is. */
export const TOOLS = /* glsl */ `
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

  /** Tilts a normal by the relief of a surface. The height is in metres and must be known for the whole pixel block. */
  vec3 embossed(vec3 normal, vec3 world, float height) {
    vec3 dx = dFdx(world);
    vec3 dy = dFdy(world);
    vec3 across = cross(dy, normal);
    vec3 along = cross(normal, dx);
    float area = dot(dx, across);
    vec3 slope = sign(area) * (dFdx(height) * across + dFdy(height) * along);
    return normalize(abs(area) * normal - slope);
  }

  /**
   * The same from a height that is known in three places: here, and \`step\` metres on along both axes of the pattern. Neighbouring pixels
   * share one difference in blocks of two by two, which shows as steps along every joint; this does not.
   */
  vec3 embossed(vec3 normal, vec3 u, vec3 v, vec3 heights, float step1) {
    return normalize(normal - (u * (heights.y - heights.x) + v * (heights.z - heights.x)) / step1);
  }

  /** Dark joints between stones laid in running bond. Returns the depth of the joint and a number for the stone. */
  vec2 masonry(vec2 at, vec2 stone, float joint, float pixel) {
    vec2 grid = at / stone;
    grid.x += mod(floor(grid.y), 2.0) * 0.5;
    vec2 edge = (0.5 - abs(fract(grid) - 0.5)) * stone;
    float gap = 1.0 - smoothstep(joint * 0.5, joint * 0.5 + 0.012 + pixel, min(edge.x, edge.y));
    float seen = smoothstep(stone.y * 0.7, stone.y * 0.18, pixel);
    return vec2(gap * seen, mix(0.5, hash1(floor(grid) + 0.5), seen));
  }

  /** The same where the eye looks along the ground: \`pixel\` is what one pixel covers along each axis. */
  vec2 masonry(vec2 at, vec2 stone, float joint, vec2 pixel) {
    vec2 grid = at / stone;
    grid.x += mod(floor(grid.y), 2.0) * 0.5;
    vec2 edge = (0.5 - abs(fract(grid) - 0.5)) * stone;
    vec2 gap = 1.0 - smoothstep(vec2(joint * 0.5), joint * 0.5 + 0.012 + pixel, edge);
    // A joint thinner than a pixel keeps its share of the pixel.
    gap *= min((joint + 0.012) / (pixel + 1e-4), 1.0) * smoothstep(stone * 0.8, stone * 0.2, pixel);
    return vec2(max(gap.x, gap.y), mix(0.5, hash1(floor(grid) + 0.5), smoothstep(0.7, 0.2, max(pixel.x / stone.x, pixel.y / stone.y))));
  }

  /** Materials write linear light; \`picture.ts\` develops it. */
  vec4 graded(vec3 color) {
    return vec4(max(color, 0.0), 1.0);
  }
`;

/** Air, sky and light. One light for everything, so nothing looks pasted in. */
export const AIR = /* glsl */ `
  ${TOOLS}
  ${MOOD}
  uniform float uTime;
  uniform float uHaze;
  uniform sampler2D uHeaven;
  uniform vec4 uBoat;
  uniform vec3 uBeam;

  vec3 skyColor(vec3 dir) {
    float up = max(dir.y, 0.0);
    vec2 flat2 = normalize(dir.xz + vec2(1e-5));
    float toKey = dot(flat2, normalize(uKey.xz)) * 0.5 + 0.5;
    vec3 low = uLow * mix(0.5, 1.15, pow(toKey, 3.0));
    vec3 color = mix(low, uMiddle, smoothstep(0.0, 0.24, up));
    color = mix(color, uZenith, smoothstep(0.12, 0.7, up));
    color += uHorizon * exp(-up * 17.0) * pow(toKey, 6.0);
    return color;
  }

  /** Sky with everything that moves on it, for surfaces that mirror it. */
  vec3 heavens(vec3 dir) {
    float up = max(dir.y, 0.0);
    vec4 moving = textureLod(uHeaven, vec2(atan(dir.z, dir.x) / 6.2831853, sqrt(up)), 0.0);
    vec3 color = skyColor(dir);
    return mix(color, color * 1.5 + uLow * 0.12, moving.a) + moving.rgb;
  }

  /** Distance turns things pale and quiet, and more so close to the water, where the mist lies. */
  vec3 throughAir(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1e-3);
    const float LAYER = 13.0;
    float rise = (world.y - max(cameraPosition.y, 0.0)) / LAYER;
    float through = abs(rise) < 1e-3 ? 1.0 : (1.0 - exp(-rise)) / rise;
    float mist = uMist * distance * exp(-max(cameraPosition.y, 0.0) / LAYER) * clamp(through, 0.0, 40.0);
    float amount = 1.0 - exp(-pow(distance * uHaze, 1.4) - mist);
    vec3 air = skyColor(vec3(dir.x, abs(dir.y) * 0.25 + 0.03, dir.z)) * 0.86;
    air += uLight * uMoon * pow(max(dot(dir, uKey), 0.0), 10.0) * 0.28;
    return mix(color, air, clamp(amount, 0.0, 1.0));
  }

  /** Light of the open sky and of the ground. */
  vec3 ambient(vec3 normal) { return mix(uBelow, uAbove, normal.y * 0.5 + 0.5); }

  /** The same in one place. Under an overcast sky it is the same everywhere. */
  vec3 shade(vec3 world, vec3 normal) { return ambient(normal); }

  /** How squarely the moon or the morning meets a surface. Nothing in the north throws a shadow. */
  float sunAt(vec3 world, vec3 normal) { return max(dot(normal, uKey), 0.0); }

  /** Soft light of the dome with a brighter side towards the moon or the morning. */
  vec3 domeLight(vec3 normal) {
    return ambient(normal) + uLight * max(dot(normal, uKey), 0.0);
  }

  /** Lamps and windows light the streets around them, and less the higher one looks. From above they add up to the glow of a city. */
  vec3 streetLight(vec3 world) {
    return (1.0 + 2.4 * smoothstep(35.0, 130.0, cameraPosition.y)) * ${ink('lamp')} * 0.05 * uLamps * exp(-max(world.y - 1.4, 0.0) * 0.13);
  }

  /** What the boat throws on things around it: a warm lantern and a headlight. */
  vec3 boatLight(vec3 world, vec3 normal) {
    if (uBoat.w < 0.01) return vec3(0.0);
    vec3 way = world - uBoat.xyz;
    float far = length(way);
    vec3 dir = way / max(far, 0.01);
    float facing = 0.25 + 0.75 * max(dot(normal, -dir), 0.0);
    vec3 lantern = mix(${ink('amber')}, ${ink('lamp')}, 0.5) * 0.62 / (1.0 + far * far * 0.12);
    float cone = smoothstep(0.9, 0.995, dot(dir, uBeam));
    vec3 head = ${ink('lamp')} * cone * 2.6 / (1.0 + far * far * 0.0035);
    return (lantern + head) * facing * uBoat.w;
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
    vec3 color = heavens(dir);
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
        lamps += ${ink('lamp')} * 0.6 * uLamps * plan.b * smoothstep(1.8, 4.6, at.y) * (1.0 - smoothstep(4.8, 8.6, at.y));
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
          vec3 wall = ${ink('concreteDark')} * 0.4 * (uAbove + uBelow) + ${ink('amber')} * lit * 0.5 * uLamps;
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
