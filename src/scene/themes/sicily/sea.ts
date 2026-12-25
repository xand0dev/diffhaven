import { hullShader } from '../harbour/hull.ts';
import { SURFACE, WAVES } from '../harbour/water.ts';
import { seaShader } from '../../../simulation/sea.ts';
import { CAUSTICS } from './caustics.ts';
import { DAYLIGHT } from './daylight.ts';
import { ink } from './palette.ts';
import { SHOALS } from './shoals.ts';

/**
 * The same waves as in the north, over a bottom that can be seen. A ray goes in, meets sand, weed or the foot of a wall, and loses
 * red on the way there and green on the way back.
 */
export const SEA = /* glsl */ `
  ${DAYLIGHT}
  ${seaShader}
  ${SURFACE.replace('uniform float uTime;', '')}
  ${WAVES}
  ${SHOALS}
  ${CAUSTICS}
  ${hullShader}
  uniform sampler2D uMirror;
  uniform highp sampler2D uMirrorDepth;
  uniform mat4 uMirrorMatrix;
  uniform mat4 uMirrorInverse;
  uniform float uMirrored;
  uniform sampler2D uFoam;
  uniform mat4 uAboard;
  uniform float uAboardOn;
  varying vec3 vWorld;
  varying vec2 vPlace;
  varying float vHeight;

  const vec3 UP = vec3(0.0, 1.0, 0.0);
  /** What a metre of clear water swallows of red, green and blue. */
  const vec3 SWALLOWED = vec3(0.36, 0.062, 0.034);
  /** Metres of water through which one cannot see. */
  const float DARK = 50.0;

  /** Rings of raindrops: slope along x and z. */
  vec2 drops(vec2 place, float scale, float shift) {
    vec2 grid = place * scale;
    vec2 cell = floor(grid);
    float beat = uTime * 1.35 + hash1(cell + shift) * 9.0;
    float turn = floor(beat);
    vec2 spot = vec2(hash1(cell + turn * 1.7 + shift), hash1(cell + turn * 3.1 + 5.0 + shift)) * 0.5 + 0.25;
    vec2 off = fract(grid) - spot;
    float away = length(off);
    float age = fract(beat);
    float ring = away - age * 0.42;
    float wave = sin(ring * 60.0) * exp(-ring * ring * 420.0) * (1.0 - age) * smoothstep(0.5, 0.3, away);
    return off / max(away, 0.01) * wave;
  }

  vec2 inMirror(vec3 world) {
    vec4 clip = uMirrorMatrix * vec4(world, 1.0);
    return clip.w <= 0.0 ? vec2(-9.0) : clip.xy / clip.w * 0.5 + 0.5;
  }

  /** How far a mirrored ray flies before it meets something. */
  float flight(vec3 bounce) {
    float far = 30.0;
    for (int i = 0; i < 3; i++) {
      vec2 uv = clamp(inMirror(vWorld + bounce * far), 0.002, 0.998);
      float depth = textureLod(uMirrorDepth, uv, 0.0).r;
      if (depth > 0.99999) return 900.0;
      vec4 at = uMirrorInverse * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
      far = clamp(length(at.xyz / at.w - vWorld), 0.15, 900.0);
    }
    return far;
  }

  vec3 reflected(vec3 bounce, float far, float blur) {
    vec3 sky = heavens(bounce);
    if (uMirrored < 0.5) return sky;
    vec2 uv = inMirror(vWorld + bounce * far);
    vec2 inside = smoothstep(vec2(0.5), vec2(0.47), abs(uv - 0.5));
    float seen = inside.x * inside.y;
    return seen <= 0.0 ? sky : mix(sky, textureLod(uMirror, uv, blur).rgb, seen);
  }

  /** The bottom or the foot of a wall, and the water before it. \`inside\` is the ray after it has gone in. */
  vec3 beneath(vec3 inside, float shore, float grain, float rough, float lit) {
    float down = max(-inside.y, 0.16);
    vec2 lean = inside.xz / down;
    float slant = length(lean);
    vec2 at = vPlace;
    float deep = 0.0;
    float wall = 0.0;
    float near = shore;
    for (int i = 0; i < 5; i++) {
      float bed = bedAt(at, near);
      float left = bed - deep;
      float toWall = near / max(slant, 0.01);
      deep += min(left, toWall);
      at = vPlace + lean * deep;
      if (left <= toWall && (left < 0.03 || near > 25.0)) break;
      near = shoreAt(at);
      if (near < 0.05) { wall = 1.0; break; }
    }
    float way = deep * sqrt(1.0 + slant * slant);

    // In deep water nothing of the bottom comes through, and nobody has to know what it looks like.
    float reached = lit;
    vec3 seen = vec3(0.0);
    if (way < DARK) {
      // The sun comes in steeply. Where its ray went through the surface decides about shadow and focus.
      vec3 sunIn = refract(-uKey, UP, 0.75);
      vec2 sunLean = sunIn.xz / max(-sunIn.y, 0.2);
      vec2 entry = at - sunLean * deep;
      float sharp = exp(-deep * 0.055) * smoothstep(1.2, 0.05, grain);
      reached = grain < 0.7 ? sunlit(vec3(entry.x, 0.03, entry.y), UP) : lit;
      // Small waves shake the picture of the bottom: what they do between two pixels blurs it.
      float blurred = grain + deep * rough * 0.6;
      float net = mix(1.0, causticAt(entry, log2(1.0 + blurred * 30.0) + max(deep - 3.0, 0.0) * 0.16), sharp);
      vec3 sun = uLight * uKey.y * reached * exp(-SWALLOWED * deep * 1.12);
      vec3 sky = (uAbove + uBelow) * 0.62 * exp(-SWALLOWED * deep * 0.8);

      vec3 ground;
      float facing = 1.0;
      if (wall > 0.5) {
        vec2 along = vec2(at.x + at.y, -deep);
        vec2 block = masonry(along, vec2(1.18, 0.47), 0.04, grain);
        ground = mix(${ink('sandstone')} * 0.42, ${ink('weed')} * 0.6, 0.45 + 0.5 * noise2(along * 2.0)) * (1.0 - 0.5 * block.x) * (0.75 + 0.5 * block.y);
        facing = 0.55;
      } else {
        // Sand in ripples, meadows of sea grass in the hollows, stones that fell from the wall.
        float tone = noise2(at * 0.21) * 0.6 + noise2(at * 0.9) * 0.4;
        float ripple = sin((at.x * 0.6 + at.y * 1.3 + noise2(at * 0.7) * 2.6) * 7.0) * 0.5 + 0.5;
        ground = ${ink('sand')} * (0.7 + 0.24 * tone) * mix(1.0, 0.86 + 0.2 * ripple, smoothstep(0.35, 0.04, grain));
        float meadow = smoothstep(0.54, 0.64, noise2(at * 0.043 + 11.0) * 0.72 + noise2(at * 0.19) * 0.28) * smoothstep(3.0, 8.0, near);
        vec3 grass = mix(vec3(0.035, 0.07, 0.03), vec3(0.09, 0.14, 0.045), noise2(at * 2.7));
        ground = mix(ground, grass, meadow * 0.9);
        vec2 cell = floor(at * 0.9);
        float size = hash1(cell + 0.7);
        float stone = smoothstep(0.3 * size + 0.06, 0.3 * size - 0.04, length(fract(at * 0.9) - 0.5 - (vec2(size, hash1(cell + 3.1)) - 0.5) * 0.4)) * step(0.45, hash1(cell + 9.0)) * smoothstep(5.0, 1.0, near);
        ground = mix(ground, mix(${ink('sandstone')} * 0.3, ${ink('weed')} * 0.5, size), stone * smoothstep(0.5, 0.1, grain));
      }
      seen = ground * (sun * net * facing + sky) * exp(-SWALLOWED * way);
    }

    // The water itself is lit too, and the deeper it is the less of the bottom comes through.
    float day = uKey.y * (0.35 + 0.65 * mix(lit, reached, 0.5));
    vec3 body = mix(uShallow, uDeep, 1.0 - exp(-max(deep - 0.8, 0.0) * 0.17));
    vec3 scattered = body * (uLight * day * 0.42 + uAbove * 0.42) * (1.0 - exp(-way * 0.105));
    return seen + scattered;
  }

  void main() {
    // Inside the hull there is no water.
    vec3 aboard = (uAboard * vec4(vWorld, 1.0)).xyz;
    if (uAboardOn > 0.5 && abs(aboard.x) < hullHalf(aboard.z, aboard.y + 0.02) - 0.035) discard;

    vec2 place = vPlace;
    vec3 ray = vWorld - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / distance;
    vec3 back = -dir;
    float grain = max(length(dFdx(place)), length(dFdy(place)));

    vec2 strength = gusts(place);
    float lane = lanes(place) * smoothstep(0.03, 0.2, grain);
    float gust = strength.y / max(uWind, 0.05);
    strength *= 1.0 - vec2(0.3, 0.72) * lane;
    vec3 waves = wavesAt(place, strength, grain);
    vec2 slope = waves.xy;
    float lost = waves.z;
    vec4 wake = wakeAt(place, clamp(log2(grain * 5.0), 0.0, 5.0));
    slope = slope * (1.0 - 0.45 * smoothstep(0.05, 0.5, wake.w)) + wake.yz;
    if (uRain > 0.01) {
      float near = exp(-distance * 0.03) * uRain;
      slope += (drops(place, 1.1, 0.0) + drops(place + 0.5, 1.9, 7.0) + drops(place, 3.1, 13.0)) * near * 0.35;
    }
    float rough = sqrt(lost * 0.5 + 0.00006 + uRain * 0.0006);

    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    // Under the surface the ray follows the slope that is there, also where the eye cannot see it.
    vec3 inside = refract(dir, normalize(vec3(-slope.x * 0.8, 1.0, -slope.y * 0.8)), 0.75);
    float facing = dot(back, normal);
    if (facing < 0.02) normal = normalize(normal + back * (0.02 - facing));
    facing = max(dot(back, normal), 0.02);

    float shore = shoreAt(place);
    float lit = sunlit(vec3(place.x, 0.05, place.y), UP);

    vec2 ahead = normalize(dir.xz);
    vec3 middle = reflect(dir, normal);
    middle.y = abs(middle.y) + 0.002;
    middle = normalize(middle);
    float far = uMirrored > 0.5 ? flight(middle) : 900.0;
    float blur = log2(1.0 + rough * 34.0 * min(far * 0.12, 1.0));
    vec3 light;
    if (facing > 0.5) {
      // Seen from above the surface gives back so little light that one look is enough.
      light = min(reflected(middle, far, blur), vec3(6.0));
    } else {
      // Neighbours look at slightly different facets, in a pattern too fine and too faint to be seen as grain.
      float shake = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      float weights = 0.0;
      light = vec3(0.0);
      const int TAKES = 5;
      for (int i = 0; i < TAKES; i++) {
        float t = (float(i) + 0.5 + shake * 0.3) / float(TAKES) * 2.0 - 1.0;
        float weight = exp(-t * t * 1.6);
        vec2 tilt = ahead * t * rough * 1.9;
        vec3 bounce = reflect(dir, normalize(normal + vec3(tilt.x, 0.0, tilt.y)));
        bounce.y = abs(bounce.y) + 0.002;
        light += min(reflected(normalize(bounce), far, blur), vec3(6.0)) * weight;
        weights += weight;
      }
      light /= weights;
    }
    float fresnel = clamp(0.02 + 0.98 * pow(1.0 - facing, 5.0) / (1.0 + rough * 7.0), 0.0, 1.0);

    vec3 color = beneath(inside, shore, grain, rough, lit);
    // The sun shines through thin crests.
    float crest = smoothstep(-0.02, 0.32, vHeight + wake.x * 1.1);
    color += uShallow * (uLight * (0.12 + 0.5 * pow(max(dot(dir, vec3(uKey.x, 0.0, uKey.z)), 0.0), 3.0)) * lit + uAbove * 0.12) * crest * 0.55;
    color = mix(color, light, fresnel);

    // Every facet that happens to face the sun.
    vec3 half1 = normalize(uKey + back);
    float wide = rough * rough + 0.0009;
    float cosine = max(dot(half1, normal), 0.0);
    float tangent = (1.0 - cosine * cosine) / max(cosine * cosine, 1e-4);
    float lobe = exp(-tangent / (2.0 * wide)) / (6.2831853 * wide * pow(cosine, 4.0) + 1e-5);
    float glint = 0.02 + 0.98 * pow(1.0 - max(dot(half1, back), 0.0), 5.0);
    color += min(uLight * lobe * glint * 0.9 / (4.0 * max(facing, 0.18)), vec3(9.0)) * lit;

    // Foam: thick where it is made, then lace, then threads. A little of it always licks at the walls.
    float breaking = smoothstep(1.0, 1.6, uWind) * smoothstep(0.1, 0.24, vHeight) * strength.x * 0.4;
    float lap = smoothstep(0.75, 0.0, shore + 0.24 * sin(uTime * 0.9 + place.x * 0.7 + place.y * 0.6) + 0.3 * noise2(place * 1.3)) * 0.34;
    float cover = clamp(wake.w * 1.05 + breaking * exp(-distance * 0.006) + lap * smoothstep(0.6, 0.1, grain), 0.0, 1.15);
    if (cover > 0.01) {
      vec2 bend = slope * 0.12;
      vec4 lace = texture2D(uFoam, place / 3.4 + bend);
      vec4 fine = texture2D(uFoam, into(place, TURN1) / 1.15 + bend);
      float sheet = lace.r * 0.62 + fine.r * 0.38;
      float edge = 1.0 - cover * 0.92;
      float foam = smoothstep(edge, edge + 0.24, sheet) * smoothstep(0.0, 0.12, cover);
      foam *= mix(0.72 + 0.28 * fine.g, 1.0, smoothstep(0.6, 1.0, cover));
      vec3 raised = normalize(normal + vec3(dFdx(sheet), 0.0, dFdy(sheet)) * 1.2);
      vec3 white = vec3(0.86, 0.9, 0.92) * (ambient(raised) * 1.1 + uLight * max(dot(raised, uKey), 0.0) * lit * 0.8);
      // Drowned bubbles make the water around milky and green.
      vec3 milk = (uShallow * 0.8 + 0.12) * (uLight * uKey.y * lit * 0.5 + uAbove * 0.6);
      color = mix(color, milk, smoothstep(0.02, 0.7, cover) * (1.0 - foam) * 0.4);
      color = mix(color, white, clamp(foam, 0.0, 0.94));
    }
    // Where the wind brushes the sea it is darker and more blue, and along the lanes it is paler.
    color *= mix(vec3(1.0), mix(vec3(1.1, 1.05, 1.0), vec3(0.84, 0.92, 0.99), clamp(gust, 0.0, 1.0)) + vec3(0.09, 0.07, 0.04) * lane, smoothstep(0.05, 0.4, grain));
    float vein = currents(place) * smoothstep(0.08, 0.5, grain);
    color *= 1.0 - vec3(0.7, 0.42, 0.2) * vein;
    // From high above the slopes that look at the sun are pale and the others dark: the sea gets its grain back.
    color *= 1.0 + clamp(dot(slope, normalize(uKey.xz)) * -3.4, -0.32, 0.5) * smoothstep(0.08, 0.5, grain);
    gl_FragColor = graded(throughAir(color, vWorld));
  }
`;

