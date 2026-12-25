import { BufferAttribute, BufferGeometry, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type Texture } from 'three';
import type { Rect } from '../../../domain/types.ts';
import { seaShader } from '../../../simulation/sea.ts';
import { hullShader } from './hull.ts';
import type { Layer } from './layer.ts';
import type { Mirror } from './mirror.ts';
import { SETS, TOWARDS, type Surface } from './ocean.ts';
import { ink } from './palette.ts';
import { SUNKEN } from './runabout.ts';
import { AIR, MIRROR, type SharedUniforms } from './shading.ts';
import { aroundIt, NORTH } from './varnish.ts';

/** Rings and spokes of the mesh, from the weakest devices up. */
const MESHES = [[90, 128], [140, 216], [210, 384]] as const;
const NEAREST = 0.7;
const FARTHEST = 4400;
/** The last ring lies beyond the feet of all mountains, or sky would show between the sea and them. */
const BEYOND = 5150;
const growth = (rings: number) => (FARTHEST / NEAREST) ** (1 / rings);

export interface WaterInputs {
  readonly sea: Surface;
  readonly mirror: Mirror | null;
  readonly wake: Texture | null;
  readonly wakeRect: Vector4;
  readonly foam: Texture;
}

export interface Water extends Layer {
  refine(grade: 0 | 1 | 2): void;
  prepare(eye: Vector3, inputs: WaterInputs): void;
}

/**
 * The surface of the harbour: waves in the mesh and in the light, foam on it, the city standing in it upside down. Another look gives
 * the same waves a colour of its own with `fragmentShader`.
 */
export function createWater(shelter: Rect, shared: SharedUniforms, fragmentShader: string = FRAGMENT): Water {
  const made: [BufferGeometry?, BufferGeometry?, BufferGeometry?] = [];
  const empty = () => ({ value: null as Texture | null });
  const [moves, slopes] = [SETS.map(empty), SETS.map(empty)];
  const uniforms = {
    ...shared,
    uShelter: { value: new Vector4(shelter.minX, shelter.minZ, shelter.maxX, shelter.maxZ) },
    uCentre: { value: new Vector3() },
    uMirror: empty(),
    uMirrorDepth: empty(),
    uMirrorMatrix: { value: new Matrix4() },
    uMirrorInverse: { value: new Matrix4() },
    uMirrored: { value: 0 },
    uWake: empty(),
    uWakeRect: { value: new Vector4(0, 0, 1, 0) },
    uFoam: empty(),
    /** Growth from ring to ring, and the angle between spokes. */
    uMesh: { value: new Vector2() },
  } satisfies Record<string, IUniform>;
  const named: Record<string, IUniform> = { ...uniforms };
  SETS.forEach((_, i) => {
    named[`uMove${i}`] = moves[i] ?? empty();
    named[`uSlope${i}`] = slopes[i] ?? empty();
  });
  const material = new ShaderMaterial({ uniforms: named, vertexShader: VERTEX, fragmentShader });
  const surface = new Mesh(new BufferGeometry(), material);
  surface.frustumCulled = false;
  // After everything solid and before the sky: water under the islands then costs nothing.
  surface.renderOrder = 0.5;
  const refine = (grade: 0 | 1 | 2) => {
    const [rings, spokes] = MESHES[grade];
    surface.geometry = made[grade] ??= mesh(MESHES[grade]);
    uniforms.uMesh.value.set(growth(rings) - 1, (2 * Math.PI) / spokes);
  };
  return {
    object: surface,
    refine,
    dispose() {
      surface.removeFromParent();
      for (const item of [...made, material]) item?.dispose();
    },
    prepare(eye, { sea, mirror, wake, wakeRect, foam }) {
      uniforms.uCentre.value.set(eye.x, 0, eye.z);
      SETS.forEach((_, i) => {
        const [move, slope] = [moves[i], slopes[i]];
        if (move) move.value = sea.moves[i] ?? null;
        if (slope) slope.value = sea.slopes[i] ?? null;
      });
      uniforms.uMirror.value = mirror?.texture ?? null;
      uniforms.uMirrorDepth.value = mirror?.depth ?? null;
      uniforms.uMirrored.value = mirror ? 1 : 0;
      if (mirror) {
        uniforms.uMirrorMatrix.value.copy(mirror.matrix);
        uniforms.uMirrorInverse.value.copy(mirror.inverse);
      }
      uniforms.uWake.value = wake;
      uniforms.uWakeRect.value.copy(wakeRect);
      uniforms.uFoam.value = foam;
    },
  };
}

/** Rings around the eye that grow with distance, so that every wave gets about the same number of points on screen. */
function mesh([rings, spokes]: readonly [number, number]): BufferGeometry {
  const position = new Float32Array(rings * spokes * 3);
  const index: number[] = [];
  for (let r = 0; r < rings; r++) {
    const radius = r === 0 ? 0 : r === rings - 1 ? BEYOND : NEAREST * growth(rings) ** r;
    for (let s = 0; s < spokes; s++) {
      const angle = ((s + (r % 2) * 0.5) / spokes) * 2 * Math.PI;
      position.set([Math.cos(angle) * radius, radius, Math.sin(angle) * radius], (r * spokes + s) * 3);
      if (r === 0) continue;
      const [a, b] = [(r - 1) * spokes + s, (r - 1) * spokes + ((s + 1) % spokes)];
      const [c, d] = [r * spokes + s, r * spokes + ((s + 1) % spokes)];
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

const f = (value: number): string => value.toFixed(5);
/** Lines of a shader for each set of waves. */
export const each = (line: (set: number, tile: number, turn: number) => string, count: number = SETS.length) =>
  SETS.slice(0, count).map(({ tile, turn }, i) => line(i, tile, turn)).join('\n    ');

/** Waves, wake and gusts as every shader of the sea reads them. */
export const SURFACE = /* glsl */ `
  ${each((i) => `uniform sampler2D uMove${i};\n  uniform sampler2D uSlope${i};`)}
  uniform sampler2D uWake;
  uniform vec4 uWakeRect;
  /** Height, slope along x and z, foam. */
  vec4 wakeAt(vec2 place, float blur) {
    if (uWakeRect.w < 0.5) return vec4(0.0);
    vec2 uv = (place - uWakeRect.xy) / uWakeRect.z + 0.5;
    if (uv.x < 0.004 || uv.y < 0.004 || uv.x > 0.996 || uv.y > 0.996) return vec4(0.0);
    return textureLod(uWake, uv, blur);
  }
  /** Into the frame of a tile, and a direction back out of it. */
  vec2 into(vec2 p, vec2 t) { return vec2(p.x * t.x - p.y * t.y, p.y * t.x + p.x * t.y); }
  vec2 outof(vec2 p, vec2 t) { return vec2(p.x * t.x + p.y * t.y, p.y * t.x - p.x * t.y); }
  ${each((i, _, turn) => `const vec2 TURN${i} = vec2(${f(Math.cos(turn))}, ${f(Math.sin(turn))});`)}
  uniform float uTime;
  float calm(vec2 p) {
    vec2 q = p * 0.021 + uTime * vec2(0.006, 0.011);
    vec2 i = floor(q);
    vec2 g = fract(q);
    g = g * g * (3.0 - 2.0 * g);
// Four corners at once, without a sine: this runs a dozen times for each pixel of the sea.
    vec4 a = fract(vec4(i.x, i.x + 1.0, i.x, i.x + 1.0) * 0.1031);
    vec4 b = fract(vec4(i.y, i.y, i.y + 1.0, i.y + 1.0) * 0.1031);
    vec4 d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33);
    vec4 n = fract((a + b + 2.0 * d) * (a + d));
    return mix(mix(n.x, n.y, g.x), mix(n.z, n.w, g.x), g.y);
  }
  /** Gusts: some water is polished, some is brushed. Strength of the long and of the short waves. */
  vec2 gusts(vec2 place) {
    float gust = smoothstep(0.14, 0.86, calm(place) * 0.4 + calm(place * 3.7 + 40.0) * 0.26 + calm(place * 0.24 - 13.0) * 0.34);
    return vec2(mix(0.68, 1.2, gust), mix(0.34, 1.3, gust)) * uWind;
  }
  /** Lanes that lie along the wind for hundreds of metres, where the water is smooth. One in the middle of a lane. */
  float lanes(vec2 place) {
    vec2 along = into(place, vec2(${f(Math.cos(TOWARDS))}, ${f(Math.sin(TOWARDS))}));
    return smoothstep(0.6, 0.86, calm(vec2(along.x * 0.85 + 30.0 * calm(place * 0.5), along.y * 0.075) + 170.0));
  }
`;

/**
 * All waves of a pixel together: slope along x and z, and how much of the slope is lost in the average, which makes the water rough.
 * A tile of waves repeats, and an eye high above would see that. From there one set in two sizes takes turns, and the long waves
 * bend and come in groups, as they do at sea.
 */
export const WAVES = /* glsl */ `
  /** What is finer than a few pixels would sparkle like sand. It stays in the light as roughness. */
  float calmed(float grain) { return mix(0.5, 2.3, smoothstep(0.005, 0.045, grain)); }

  vec3 wavesAt(vec2 place, vec2 strength, float grain) {
    float high = smoothstep(0.1, 0.45, grain);
    vec2 bent = place;
    float group = 1.0;
    if (high > 0.0) {
      bent += (vec2(calm(place * 0.8 + 11.0), calm(place * 0.8 - 23.0)) - 0.5) * 26.0 * high;
      group = mix(1.0, 0.15 + 1.5 * calm(place * 0.62 + 57.0), high);
    }
    vec2 slope = swell(bent, uTime, grain * 0.5).yz * group;
    float bias = calmed(grain);
    float lost = 0.0;
    vec3 seen;
    ${each((i, tile) => `seen = texture2D(uSlope${i}, into(place, TURN${i}) / ${f(tile)}, bias).xyz;
    ${i === 0 ? `if (high > 0.0) {
      vec3 other = texture2D(uSlope0, into(place, vec2(0.92106, 0.38942)) / ${f(tile * 1.73)}, bias).xyz;
      other.xy = into(outof(other.xy, vec2(0.92106, 0.38942)), TURN0);
      seen = mix(seen, other, smoothstep(0.38, 0.62, calm(place * 0.45 + 90.0)) * high);
    }
    ` : ''}lost += max(seen.z - dot(seen.xy, seen.xy), 0.0) * ${i === 0 ? 'strength.x * strength.x' : 'strength.y * strength.y'};
    slope += outof(seen.xy, TURN${i}) * ${i === 0 ? 'strength.x' : 'strength.y'};`)}
    return vec3(slope, lost);
  }

  /** Currents, seen from high above: broad veins in which the sea is a little darker or a little paler, from -1 to 1. */
  float currents(vec2 place) {
    vec2 bend = vec2(calm(place * 0.13 + 3.0), calm(place * 0.13 - 41.0)) - 0.5;
    vec2 at = place + bend * 420.0;
    float veins = abs(calm(at * 0.21) - calm(at * 0.21 + 77.0));
    return (smoothstep(0.0, 0.34, veins) - 0.5) * 1.3 + (calm(at * 0.62) - 0.5) * 0.7;
  }
`;


const VERTEX = /* glsl */ `
  ${seaShader}
  ${SURFACE}
  uniform vec3 uCentre;
  uniform vec2 uMesh;
  varying vec3 vWorld;
  varying vec2 vPlace;
  varying float vHeight;
  void main() {
    vec2 place = uCentre.xz + position.xz;
    // The y of a point keeps its distance from the eye, which tells how far apart the points are here.
    float grain = position.y * max(uMesh.x, uMesh.y);
    float height = swell(place, uTime, grain).x;
    vec2 strength = gusts(place);
    float texels = float(textureSize(uMove0, 0).x);
    ${each((i, tile) => `vec3 move${i} = textureLod(uMove${i}, into(place, TURN${i}) / ${f(tile)}, max(log2(grain * 1.5 * texels / ${f(tile)}), 0.0)).xyz * ${i === 0 ? 'strength.x' : 'strength.y'};
    move${i}.xz = outof(move${i}.xz, TURN${i});`, 2)}
    vec3 moved = move0 + move1 * smoothstep(60.0, 25.0, position.y);
    height += moved.y;
    vHeight = height;
    height += wakeAt(place, 0.0).x * smoothstep(90.0, 60.0, position.y);
    vPlace = place;
    vWorld = vec3(place.x + moved.x, height, place.y + moved.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR.replace('uniform float uTime;', '')}
  ${seaShader}
  ${SURFACE}
  ${WAVES}
  ${MIRROR}
  ${aroundIt(NORTH.depths)}
  ${hullShader}
  uniform sampler2D uMirror;
  uniform highp sampler2D uMirrorDepth;
  uniform mat4 uMirrorMatrix;
  uniform mat4 uMirrorInverse;
  uniform float uMirrored;
  uniform sampler2D uFoam;
  uniform mat4 uAboard;
  uniform mat4 uAfloat;
  uniform float uAboardOn;
  varying vec3 vWorld;
  varying vec2 vPlace;
  varying float vHeight;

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

  /** How far a mirrored ray flies before it meets something. Two looks at the depth of the mirror are enough. */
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

  vec3 beyond(vec3 bounce) { return uAroundOn > 0.5 ? aroundAt(bounce, 1.0) : heavens(bounce); }

  vec3 reflected(vec3 bounce, float far, float blur) {
    if (uMirrored < 0.5) return mirrored(vWorld, bounce);
    vec2 uv = inMirror(vWorld + bounce * far);
    vec2 inside = smoothstep(vec2(0.5), vec2(0.47), abs(uv - 0.5));
    float seen = inside.x * inside.y;
    if (seen <= 0.0) return beyond(bounce);
    vec3 here = textureLod(uMirror, uv, blur).rgb;
    return seen >= 1.0 ? here : mix(beyond(bounce), here, seen);
  }

  /** Light that a lamp under water scatters towards the eye along a ray, up to the end of sight. */
  float veil(vec3 lamp, vec3 ray, float thick) {
    vec3 to = lamp - vWorld;
    float along = dot(to, ray);
    float off = sqrt(max(dot(to, to) - along * along, 0.0)) + 0.05;
    return (atan((9.0 - along) / off) + atan(along / off)) / off * exp(-thick * (max(along, 0.0) + off));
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
    // Metres of water behind one pixel, along the worse direction.
    float grain = max(length(dFdx(place)), length(dFdy(place)));

    vec2 strength = gusts(place);
    float lane = lanes(place) * smoothstep(0.03, 0.2, grain);
    strength *= 1.0 - vec2(0.3, 0.72) * lane;
    vec3 waves = wavesAt(place, strength, grain);
    vec2 slope = waves.xy;
    float lost = waves.z;
    vec4 wake = wakeAt(place, clamp(log2(grain * 5.0), 0.0, 5.0));
    // Bubbles smother the small waves behind the screw.
    slope = slope * (1.0 - 0.45 * smoothstep(0.05, 0.5, wake.w)) + wake.yz;
    if (uRain > 0.01) {
      float near = exp(-distance * 0.03) * uRain;
      slope += (drops(place, 1.1, 0.0) + drops(place + 0.5, 1.9, 7.0) + drops(place, 3.1, 13.0)) * near * 0.35;
    }
    float rough = sqrt(lost * 0.5 + 0.00006 + uRain * 0.0006);

    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    // A slope that faces away from the eye is hidden behind the wave before it.
    float facing = dot(back, normal);
    if (facing < 0.02) normal = normalize(normal + back * (0.02 - facing));
    facing = max(dot(back, normal), 0.02);

    // Light arrives from many facets. Seen from the side they spread it up and down, so lamps become columns.
    vec2 ahead = normalize(dir.xz);
    vec3 light = vec3(0.0);
    vec3 middle = reflect(dir, normal);
    middle.y = abs(middle.y) + 0.002;
    middle = normalize(middle);
    if (uMirrored < 0.5) {
      light = min(mirrored(vWorld, middle), vec3(12.0));
    } else {
      float far = flight(middle);
      float weights = 0.0;
      // Neighbours look at slightly different facets, in a pattern too fine and too faint to be seen as grain.
      float shake = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      float blur = log2(1.0 + rough * 34.0 * min(far * 0.12, 1.0));
      const int TAKES = 6;
      for (int i = 0; i < TAKES; i++) {
        float t = (float(i) + 0.5 + shake * 0.3) / float(TAKES) * 2.0 - 1.0;
        float weight = exp(-t * t * 1.6);
        vec2 tilt = ahead * t * rough * 1.9;
        vec3 bounce = reflect(dir, normalize(normal + vec3(tilt.x, 0.0, tilt.y)));
        bounce.y = abs(bounce.y) + 0.002;
        light += min(reflected(normalize(bounce), far, blur), vec3(12.0)) * weight;
        weights += weight;
      }
      light /= weights;
    }

    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0) / (1.0 + rough * 6.0);
    // Exposed for the night, water gives back more than the formula alone.
    fresnel = clamp(fresnel * 1.1 + 0.03, 0.0, 1.0);

    // Light that went in and came out again: cold in the deep, greener through thin crests.
    vec3 deep = ${ink('deepWater')} * 0.45 + vec3(0.012, 0.06, 0.075) * (uAbove + uBelow);
    float crest = smoothstep(-0.06, 0.3, vHeight + wake.x) * (0.35 + 1.4 * pow(max(dot(dir, uKey), 0.0), 3.0));
    deep += vec3(0.02, 0.15, 0.14) * crest * (uAbove + uLight * 0.7);
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 thrown = boatLight(vWorld, up);
    deep += thrown * vec3(0.035, 0.07, 0.065);

    // Two lamps under the stern make the water itself glow. Waves bend the way into it.
    vec3 glow = vec3(0.0);
    if (uAboardOn > 0.5) {
      vec3 into1 = refract(dir, normal, 0.75);
      ${SUNKEN.map((at) => `{
        vec3 lamp = (uAfloat * vec4(${at.map(f).join(', ')}, 1.0)).xyz;
        glow += vec3(0.05, 1.0, 0.0) * veil(lamp, into1, 0.42) + vec3(0.0, 0.0, 1.1) * veil(lamp, into1, 0.5) + vec3(0.12, 0.0, 0.0) * veil(lamp, into1, 1.3);
      }`).join('\n      ')}
      deep += glow * vec3(0.05, 0.03, 0.034);
    }

    vec3 color = mix(deep, light, fresnel);

    // The path of the moon: every facet that happens to face it.
    vec3 half1 = normalize(uKey + back);
    float wide = rough * rough + 0.0007;
    float cosine = max(dot(half1, normal), 0.0);
    float tangent = (1.0 - cosine * cosine) / max(cosine * cosine, 1e-4);
    float lobe = exp(-tangent / (2.0 * wide)) / (6.2831853 * wide * pow(cosine, 4.0) + 1e-5);
    float glint = 0.02 + 0.98 * pow(1.0 - max(dot(half1, back), 0.0), 5.0);
    color += min(uLight * lobe * glint * mix(0.12, 0.5, uMoon) / (4.0 * max(facing, 0.18)), vec3(16.0)) * smoothstep(0.0, 0.06, uKey.y);

    // Foam: a thick sheet where it is made, holes that grow with its age, at last only threads.
    float breaking = smoothstep(1.25, 1.75, uWind) * smoothstep(0.1, 0.24, vHeight) * strength.x * 0.4;
    float cover = clamp(wake.w + breaking * exp(-distance * 0.006), 0.0, 1.15);
    if (cover > 0.01) {
      vec2 lean = slope * 0.12;
      vec4 lace = texture2D(uFoam, place / 3.4 + lean);
      vec4 fine = texture2D(uFoam, into(place, TURN1) / 1.15 + lean);
      float sheet = lace.r * 0.62 + fine.r * 0.38;
      float edge = 1.0 - cover * 0.92;
      float foam = smoothstep(edge, edge + 0.24, sheet) * smoothstep(0.0, 0.12, cover);
      foam *= mix(0.72 + 0.28 * fine.g, 1.0, smoothstep(0.6, 1.0, cover));
      vec3 raised = normalize(normal + vec3(dFdx(sheet), 0.0, dFdy(sheet)) * 1.2);
      vec3 gathered = uAroundOn > 0.5 ? aroundAt(up, 6.0) * 1.2 + aroundAt(vec3(0.0, 0.1, 0.0) - dir * vec3(1.0, 0.0, 1.0), 5.0) * 0.9 : vec3(0.0);
      vec3 white = vec3(0.8, 0.87, 0.9) * (domeLight(raised) * 0.9 + gathered + uLight * 0.3 + thrown * 0.4 + glow * vec3(0.03, 0.03, 0.034));
      color = mix(color, white, clamp(foam, 0.0, 0.92));
      // Drowned bubbles make the water around milky.
      color += (deep * 1.6 + vec3(0.012, 0.045, 0.05) * (uAbove + uBelow) * 2.0) * smoothstep(0.02, 0.6, cover) * (1.0 - foam) * 0.5;
    }

    color *= 1.0 - 0.3 * currents(place) * smoothstep(0.08, 0.5, grain);
    gl_FragColor = graded(throughAir(color, vWorld));
  }
`;
