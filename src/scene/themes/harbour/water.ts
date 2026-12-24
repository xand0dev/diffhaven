import { BufferAttribute, BufferGeometry, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4, type Texture } from 'three';
import type { Rect } from '../../../domain/types.ts';
import { seaShader } from '../../../simulation/sea.ts';
import type { Layer } from './layer.ts';
import { layer } from './layer.ts';
import { ink } from './palette.ts';
import { RIPPLE_SLOPE, RIPPLE_TILES } from './ripples.ts';
import { AIR, MIRROR, type SharedUniforms } from './shading.ts';

const RINGS = 168;
const SPOKES = 240;
const NEAREST = 0.8;
const FARTHEST = 4400;
const GROWTH = (FARTHEST / NEAREST) ** (1 / RINGS);

export interface WaterInputs {
  readonly ripples: Texture;
  readonly mirror: Texture | null;
  readonly mirrorMatrix: Matrix4;
  readonly wake: Texture;
  readonly wakeRect: Vector4;
}

export interface Water extends Layer {
  prepare(eye: Vector3, inputs: WaterInputs): void;
}

/** The surface of the harbour: long waves in the mesh, short ones in the light, the city standing in it upside down. */
export function createWater(shelter: Rect, shared: SharedUniforms): Water {
  const geometry = rings();
  const uniforms = {
    ...shared,
    uShelter: { value: new Vector4(shelter.minX, shelter.minZ, shelter.maxX, shelter.maxZ) },
    uCentre: { value: new Vector3() },
    uRipples: { value: null as Texture | null },
    uMirror: { value: null as Texture | null },
    uMirrorMatrix: { value: new Matrix4() },
    uMirrored: { value: 0 },
    uWake: { value: null as Texture | null },
    uWakeRect: { value: new Vector4(0, 0, 1, 0) },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    ...layer(mesh, geometry, material),
    prepare(eye, { ripples, mirror, mirrorMatrix, wake, wakeRect }) {
      uniforms.uCentre.value.set(eye.x, 0, eye.z);
      uniforms.uRipples.value = ripples;
      uniforms.uMirror.value = mirror;
      uniforms.uMirrored.value = mirror ? 1 : 0;
      uniforms.uMirrorMatrix.value.copy(mirrorMatrix);
      uniforms.uWake.value = wake;
      uniforms.uWakeRect.value.copy(wakeRect);
    },
  };
}

/** Rings around the eye that grow with distance, so that every wave gets about the same number of points on screen. */
function rings(): BufferGeometry {
  const position = new Float32Array(RINGS * SPOKES * 3);
  const index: number[] = [];
  for (let r = 0; r < RINGS; r++) {
    const radius = r === 0 ? 0 : NEAREST * GROWTH ** r;
    for (let s = 0; s < SPOKES; s++) {
      const angle = ((s + (r % 2) * 0.5) / SPOKES) * 2 * Math.PI;
      position.set([Math.cos(angle) * radius, radius, Math.sin(angle) * radius], (r * SPOKES + s) * 3);
      if (r === 0) continue;
      const [a, b] = [(r - 1) * SPOKES + s, (r - 1) * SPOKES + ((s + 1) % SPOKES)];
      const [c, d] = [r * SPOKES + s, r * SPOKES + ((s + 1) % SPOKES)];
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

const WAKE = /* glsl */ `
  uniform sampler2D uWake;
  uniform vec4 uWakeRect;
  /** Height, slope along x and z, foam. */
  vec4 wakeAt(vec2 place) {
    if (uWakeRect.w < 0.5) return vec4(0.0);
    vec2 uv = (place - uWakeRect.xy) / uWakeRect.z + 0.5;
    if (uv.x < 0.01 || uv.y < 0.01 || uv.x > 0.99 || uv.y > 0.99) return vec4(0.0);
    float cell = 1.0 / float(textureSize(uWake, 0).x);
    float metres = cell * uWakeRect.z;
    vec4 here = textureLod(uWake, uv, 0.0);
    float east = textureLod(uWake, uv + vec2(cell, 0.0), 0.0).r;
    float west = textureLod(uWake, uv - vec2(cell, 0.0), 0.0).r;
    float south = textureLod(uWake, uv + vec2(0.0, cell), 0.0).r;
    float north = textureLod(uWake, uv - vec2(0.0, cell), 0.0).r;
    vec2 edge = smoothstep(vec2(0.5), vec2(0.42), abs(uv - 0.5));
    return vec4(here.r, vec2(east - west, south - north) / (2.0 * metres), here.b) * edge.x * edge.y;
  }
`;

const VERTEX = /* glsl */ `
  ${seaShader}
  uniform float uTime;
  uniform vec3 uCentre;
  ${WAKE}
  varying vec3 vWorld;
  varying float vHeight;
  void main() {
    vec2 place = uCentre.xz + position.xz;
    // The y of a point keeps its distance from the eye, which tells how far apart the points are here.
    float grain = max(position.y * ${(GROWTH - 1).toFixed(5)}, position.y * ${((2 * Math.PI) / SPOKES).toFixed(5)});
    float height = swell(place, uTime, grain).x;
    vHeight = height;
    height += wakeAt(place).x * smoothstep(70.0, 40.0, position.y);
    vWorld = vec3(place.x, height, place.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  ${MIRROR}
  ${seaShader}
  ${WAKE}
  uniform sampler2D uRipples;
  uniform sampler2D uMirror;
  uniform mat4 uMirrorMatrix;
  uniform float uMirrored;
  varying vec3 vWorld;
  varying float vHeight;

  /** Rings of raindrops: slope along x and z. */
  vec2 drops(vec2 place, float scale, float shift) {
    vec2 grid = place * scale;
    vec2 cell = floor(grid);
    vec2 sum = vec2(0.0);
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

  vec3 reflected(vec3 bounce, float blur) {
    if (uMirrored < 0.5) return mirrored(vWorld, bounce);
    // Where the light comes from, as the mirrored camera sees it.
    vec4 clip = uMirrorMatrix * vec4(vWorld + bounce * 46.0, 1.0);
    vec2 uv = clip.xy / max(clip.w, 0.001) * 0.5 + 0.5;
    vec2 inside = smoothstep(vec2(0.5), vec2(0.485), abs(uv - 0.5));
    float seen = inside.x * inside.y * step(0.0, clip.w);
    vec3 sky = heavens(bounce);
    if (seen <= 0.0) return sky;
    return mix(sky, textureLod(uMirror, uv, blur).rgb, seen);
  }

  void main() {
    vec2 place = vWorld.xz;
    vec3 ray = vWorld - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / distance;
    vec3 back = -dir;

    // Metres of water behind one pixel, along the worse direction.
    vec2 fx = dFdx(place);
    vec2 fy = dFdy(place);
    float grain = max(length(fx), length(fy));

    // Gusts: some water is polished, some is brushed.
    float gust = smoothstep(0.25, 0.8, noise2(place * 0.011 + uTime * 0.012) * 0.65 + noise2(place * 0.043 - uTime * 0.02) * 0.35);
    float brushed = mix(0.45, 1.3, gust) * uWind;

    vec2 slope = swell(place, uTime, grain * 0.5).yz;
    const mat2 TURN = mat2(0.81, 0.59, -0.59, 0.81);
    vec4 long1 = texture2D(uRipples, place / ${RIPPLE_TILES[0].toFixed(2)});
    vec4 long2 = texture2D(uRipples, TURN * place / ${(RIPPLE_TILES[0] * 2.7).toFixed(2)} + 0.37);
    vec4 short1 = texture2D(uRipples, place / ${RIPPLE_TILES[1].toFixed(2)} + 0.13);
    slope += (long1.xy + long2.xy * TURN * 0.8) * brushed * 0.8 + short1.zw * brushed;
    vec4 wake = wakeAt(place);
    slope += wake.yz;
    if (uRain > 0.01) {
      float near = exp(-distance * 0.03) * uRain;
      slope += (drops(place, 1.1, 0.0) + drops(place + 0.5, 1.9, 7.0) + drops(place, 3.1, 13.0)) * near * 0.35;
    }

    // Waves too small for a pixel still scatter light: their slope becomes roughness.
    float lost = ${(RIPPLE_SLOPE[1]).toFixed(5)} * smoothstep(0.02, 0.6, grain) + ${(RIPPLE_SLOPE[0] * 1.6).toFixed(5)} * smoothstep(0.2, 7.0, grain);
    float rough = sqrt(lost) * brushed + 0.012 + uRain * 0.02;

    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    // A slope that faces away from the eye is hidden behind the wave before it.
    float facing = dot(back, normal);
    if (facing < 0.03) normal = normalize(normal + back * (0.03 - facing));
    facing = max(dot(back, normal), 0.03);

    // Light arrives from many facets. Seen from the side they spread it up and down, so lamps become columns.
    vec2 away2 = normalize(dir.xz);
    vec3 light = vec3(0.0);
    float weights = 0.0;
    float shake = hash1(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5;
    const int TAKES = 7;
    for (int i = 0; i < TAKES; i++) {
      float t = (float(i) + 0.5 + shake * 0.9) / float(TAKES) * 2.0 - 1.0;
      float weight = exp(-t * t * 1.6);
      vec2 tilt = away2 * t * rough * 1.75;
      vec3 facet = normalize(normal + vec3(tilt.x, 0.0, tilt.y));
      vec3 bounce = reflect(dir, facet);
      bounce.y = abs(bounce.y) + 0.002;
      light += min(reflected(normalize(bounce), log2(1.0 + rough * 34.0)), vec3(9.0)) * weight;
      weights += weight;
      if (uMirrored < 0.5 && i == 0) { light /= weight; weights = 1.0; break; }
    }
    light /= weights;

    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0) / (1.0 + rough * 5.0);
    // Exposed for the night, water gives back more than the formula alone.
    fresnel = clamp(fresnel * 1.15 + 0.045, 0.0, 1.0);

    // Light that went in and came out again: cold in the deep, greener through thin crests.
    vec3 deep = ${ink('deepWater')} * 0.5 + vec3(0.014, 0.062, 0.075) * (uAbove + uBelow);
    float crest = smoothstep(-0.05, 0.36, vHeight + wake.x * 2.2) * (0.4 + 0.6 * pow(max(dot(dir, uKey), 0.0), 3.0));
    deep += vec3(0.03, 0.13, 0.12) * crest * (uAbove + uLight * 0.5);
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 thrown = boatLight(vWorld, up);
    deep += thrown * vec3(0.05, 0.085, 0.08);

    vec3 color = mix(deep, light, fresnel);

    // The path of the moon: every facet that happens to face it.
    vec3 half1 = normalize(uKey + back);
    float wide = rough * rough + 0.0011;
    float cosine = max(dot(half1, normal), 0.0);
    float tangent = (1.0 - cosine * cosine) / max(cosine * cosine, 1e-4);
    float lobe = exp(-tangent / (2.0 * wide)) / (6.2831853 * wide * pow(cosine, 4.0) + 1e-5);
    float glint = 0.02 + 0.98 * pow(1.0 - max(dot(half1, back), 0.0), 5.0);
    color += uLight * lobe * glint * mix(0.12, 0.5, uMoon) / (4.0 * max(facing, 0.18)) * smoothstep(0.0, 0.06, uKey.y);

    // Foam: thick behind the screw, torn into lace as it ages.
    float lace = noise2(place * 2.6 + slope * 3.0) * 0.5 + noise2(place * 6.3 - slope * 4.0) * 0.32 + noise2(place * 14.0) * 0.18;
    float foam = smoothstep(1.0 - wake.w * 0.8, 1.22 - wake.w * 0.5, lace + 0.1) * smoothstep(0.02, 0.22, wake.w);
    vec3 white = vec3(0.74, 0.83, 0.88) * (domeLight(normal) * 1.25 + uLight * 0.25 + thrown * 0.32 + 0.012);
    color = mix(color, white, clamp(foam, 0.0, 0.8));

    // On clear nights the sea answers every touch with cold light of its own.
    float stirred = smoothstep(0.03, 0.9, wake.w) * 0.6 + smoothstep(0.1, 0.55, length(wake.yz)) * 0.13;
    float sparks = pow(noise2(place * 7.0 + uTime * 0.5), 5.0) * 4.2 + pow(noise2(place * 23.0 - uTime), 9.0) * 14.0 * smoothstep(0.12, 0.02, grain) + 0.3;
    color += vec3(0.01, 0.29, 0.36) * stirred * sparks * uStars * (0.35 + 0.65 * lace * lace * 2.0);

    gl_FragColor = graded(throughAir(color, vWorld));
  }
`;
