import { DoubleSide, Group, ShaderMaterial, type BufferGeometry, type Object3D } from 'three';
import { coarse } from '../coarse.ts';
import type { Sight } from '../flock.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { flockOf, type Placement } from '../harbour/props.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { drawLeaves, TWIGS } from './leaves.ts';
import { ink } from './palette.ts';
import { BARE, GREEN } from './plants.ts';
import { casting, crowdOf, type Solid } from './shadows.ts';

/** Leaves and stems in the wind. \`aTrait\` holds what it is, how much light gets there, and how far the wind moves it. */
export const GREEN_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  attribute vec3 aTrait;
  attribute vec2 aVary;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vTwig;
  varying vec3 vTrait;
  varying float vTint;
  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vec3 foot = instanceMatrix[3].xyz;
    float beat = uTime * 1.15 + foot.x * 0.21 + foot.z * 0.17;
    float gust = sin(beat) * 0.6 + sin(beat * 2.3 + position.y) * 0.25;
    float flutter = sin(uTime * 4.1 + world.x * 3.1 + world.y * 2.3 + world.z * 2.7) * 0.18;
    world.xyz += vec3(0.075, 0.012, 0.05) * (gust + flutter) * aTrait.z * (0.4 + uWind);
    vNormalW = mat3(instanceMatrix) * normal;
    if (abs(aTrait.x - ${GREEN.fruit}.0) < 0.5) {
      // Fruit is flat and turns to whoever looks, in front of what it grows on. Its normal holds how large it is.
      world.xyz += vec3((uv * 2.0 - 1.0) * normal.xy, normal.x * 0.8) * mat3(viewMatrix) * length(instanceMatrix[1].xyz);
    }
    vWorld = world.xyz;
    vTwig = uv;
    vTrait = aTrait;
    vTint = aVary.x;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** What cuts the leaves out, for the picture and for the shadows. */
const HOLES = /* glsl */ `
  varying vec2 vTwig;
  varying vec3 vTrait;
  ${TWIGS}
`;

const SHADE = /* glsl */ `
  ${HOLES}
  void main() {
    if (vTrait.x < ${(BARE - 0.5).toFixed(1)} && texture2D(uLeaves, vTwig).a < 0.42) discard;
    if (abs(vTrait.x - ${GREEN.fruit}.0) < 0.5 && length(vTwig - 0.5) > 0.5) discard;
    gl_FragColor = vec4(1.0);
  }
`;

const tone = (r: number, g: number, b: number): string => `vec3(${r}, ${g}, ${b})`;
/** Leaves in their own shade and at their brightest, by kind. */
const LEAVES: readonly (readonly [string, string])[] = [
  [tone(0.026, 0.06, 0.012), tone(0.19, 0.31, 0.045)], // lemon
  [tone(0.075, 0.095, 0.05), tone(0.4, 0.44, 0.27)], // olive
  [tone(0.022, 0.05, 0.014), tone(0.17, 0.27, 0.05)], // pine
  [tone(0.012, 0.032, 0.013), tone(0.075, 0.135, 0.04)], // cypress
  [tone(0.03, 0.065, 0.022), tone(0.19, 0.3, 0.09)], // oleander
  [tone(0.04, 0.072, 0.02), tone(0.3, 0.38, 0.1)], // palm
  [tone(0.035, 0.075, 0.012), tone(0.3, 0.42, 0.06)], // vine
  [tone(0.03, 0.075, 0.02), tone(0.23, 0.36, 0.08)], // balcony
  [tone(0.03, 0.065, 0.02), tone(0.2, 0.32, 0.08)], // bloom
  [tone(0.16, 0.1, 0.045), tone(0.46, 0.33, 0.17)], // dry
];

export const GREEN_FRAGMENT = /* glsl */ `
  ${DAYLIGHT}
  ${HOLES}
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vTint;

  void main() {
    int kind = int(vTrait.x + 0.5);
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 color = vec3(0.1);
    float thin = 0.0;
    float cover = 1.0;
    float gloss = 0.0;
    if (kind < ${BARE}) {
      vec4 twig = twigAt(vTwig);
      float edge = max(fwidth(twig.a), 0.02);
      cover = clamp((twig.a - 0.5) / edge + 0.5, 0.0, 1.0);
      if (cover < 0.3) discard;
      const vec3 DARK[${LEAVES.length}] = vec3[${LEAVES.length}](${LEAVES.map(([dark]) => dark).join(', ')});
      const vec3 PALE[${LEAVES.length}] = vec3[${LEAVES.length}](${LEAVES.map(([, pale]) => pale).join(', ')});
      color = mix(DARK[kind], PALE[kind], twig.r * (0.72 + 0.28 * twig.b)) * mix(vec3(0.86, 0.95, 1.1), vec3(1.16, 1.04, 0.8), vTint);
      thin = 0.55;
      if (twig.g > 0.2 && (kind == ${GREEN.bloom} || kind == ${GREEN.oleander} || kind == ${GREEN.balcony})) {
        // Petals. Only the bougainvillea may be magenta.
        vec3 petal = vTint < 0.36 ? vec3(0.93, 0.91, 0.84) : vTint < 0.62 ? vec3(0.97, 0.78, 0.2) : vTint < 0.84 ? vec3(0.96, 0.44, 0.1) : vec3(0.95, 0.62, 0.42);
        if (kind == ${GREEN.bloom}) petal = mix(${ink('bloom')}, ${ink('petal')}, twig.b);
        color = petal * (0.5 + 0.55 * twig.r);
        thin = 0.7;
      }
      gloss = kind == ${GREEN.lemon} || kind == ${GREEN.balcony} ? 0.05 : 0.015;
      // Each card is a little rounded: its middle faces the eye more than its rim.
      normal = normalize(normal + (twig.r - 0.6) * 0.5 * cross(normal, vec3(0.3, 0.8, 0.2)));
    } else if (kind == ${GREEN.bark}) {
      vec2 at = vTwig * vec2(5.0, 3.4);
      float rough = noise2(at * vec2(2.4, 1.0)) * 0.6 + noise2(at * vec2(6.0, 2.4)) * 0.4;
      color = mix(vec3(0.1, 0.07, 0.05), vec3(0.4, 0.3, 0.215), rough) * mix(0.85, 1.1, vTint);
      normal = embossed(normal, vWorld, rough * 0.035 * smoothstep(0.03, 0.006, length(fwidth(vWorld))));
    } else if (kind == ${GREEN.stem}) {
      color = vec3(0.2, 0.2, 0.08);
    } else if (kind == ${GREEN.cactus}) {
      vec2 spot = abs(fract(vTwig * vec2(18.0, 9.0) + vec2(floor(vTwig.y * 9.0) * 0.5, 0.0)) - 0.5);
      float spine = smoothstep(0.2, 0.08, length(spot)) * smoothstep(0.03, 0.008, length(fwidth(vWorld)));
      color = mix(vec3(0.15, 0.24, 0.085), vec3(0.32, 0.4, 0.15), noise2(vTwig * 6.0 + vTint * 9.0));
      color = mix(color, vec3(0.62, 0.58, 0.4), spine * 0.7);
      gloss = 0.03;
    } else if (kind == ${GREEN.agave}) {
      color = mix(vec3(0.17, 0.27, 0.2), vec3(0.42, 0.52, 0.4), vTwig.y * 0.7 + 0.2 * noise2(vTwig * vec2(3.0, 20.0)));
      color = mix(color, vec3(0.72, 0.68, 0.36), smoothstep(0.72, 0.86, vTwig.x));
      gloss = 0.04;
    } else if (kind == ${GREEN.fruit}) {
      vec2 on = vTwig * 2.0 - 1.0;
      float rim = length(on);
      cover = clamp((1.0 - rim) / max(fwidth(rim), 0.02) + 0.5, 0.0, 1.0);
      if (cover < 0.3) discard;
      normal = vec3(on, sqrt(max(1.0 - rim * rim, 0.0))) * mat3(viewMatrix);
      color = mix(${ink('lemon')}, ${ink('orange')}, smoothstep(0.62, 0.7, vTint)) * (0.86 + 0.2 * noise2(vWorld.xy * 40.0));
      gloss = 0.08;
    } else if (kind == ${GREEN.pot}) {
      color = mix(${ink('terracotta')}, ${ink('tilePale')}, 0.4 * noise2(vWorld.xy * 9.0) + 0.3 * vTint) * (0.8 + 0.25 * noise2(vTwig * vec2(3.0, 30.0)));
    } else if (kind == ${GREEN.glazed}) {
      // White glaze with a painted belt.
      float around = vTwig.x * 12.0;
      float belt = smoothstep(0.02, 0.0, abs(abs(vTwig.y - 0.36) - 0.13) - 0.012);
      float leaf = smoothstep(0.42, 0.34, length(vec2(fract(around) - 0.5, (vTwig.y - 0.36) * 4.2)));
      color = ${ink('majolica')} * 0.94;
      color = mix(color, mix(${ink('cobalt')}, ${ink('lemon')}, step(0.5, fract(around * 0.5))), leaf);
      color = mix(color, ${ink('cobalt')}, belt);
      gloss = 0.16;
    } else if (kind == ${GREEN.petal}) {
      color = mix(${ink('bloom')}, ${ink('petal')}, vTint) * 0.95;
      thin = 0.7;
    } else {
      color = vec3(0.016, 0.03, 0.012);
    }

    vec3 cool = shade(vWorld, normal);
    float facing = dot(normal, uKey);
    float reached = sunlit(vWorld, normal);
    // The sun goes round a leaf and through it.
    float sun = mix(max(facing, 0.0), max(facing * 0.6 + 0.4, 0.0), thin) * reached;
    float through1 = thin * reached * (0.3 + 0.7 * pow(max(dot(view, uKey), 0.0), 3.0)) * (1.0 - 0.6 * max(facing, 0.0));
    vec3 lit = color * (cool * vTrait.y + uLight * sun * mix(vTrait.y, 1.0, 0.4)) + color * vec3(1.25, 1.3, 0.55) * uLight * through1 * 0.62 * vTrait.y;
    if (kind == ${GREEN.bloom} || kind == ${GREEN.petal} || (kind < ${BARE} && color.r > color.g * 1.2)) lit = color * (cool * vTrait.y + uLight * (sun + through1 * 0.75) * mix(vTrait.y, 1.0, 0.4));
    if (gloss > 0.0) lit += heavens(reflect(view, normal)) * gloss * vTrait.y * (0.5 + 3.0 * pow(1.0 - abs(dot(view, normal)), 4.0));
    gl_FragColor = vec4(graded(throughAir(lit, vWorld)).rgb, cover);
  }
`;

/** The material of everything that grows. Several draw calls share it. */
export function greenMaterial(shared: SunUniforms): ShaderMaterial {
  const material = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...shared, uLeaves: { value: drawLeaves() } }, vertexShader: GREEN_VERTEX, fragmentShader: GREEN_FRAGMENT,
  });
  material.alphaToCoverage = true;
  return material;
}

export interface Bed {
  readonly grow: () => BufferGeometry;
  readonly places: readonly Placement[];
  /** Metres from which it can still be made out; endless when left out. */
  readonly reach?: number;
}

export interface Greenery extends Layer {
  readonly material: ShaderMaterial;
  readonly solids: readonly Solid[];
  /** Pots and the like, which neither the water nor the hull of the boat has to show. */
  readonly small: readonly Object3D[];
  /** Draws what is in view, leaf by leaf up to `detail` metres. */
  update(detail: number): void;
  /** Leaves the small ones out. */
  thin(thinned: boolean): void;
}

/** What nobody makes out from farther away than this is small. */
const SMALL = 160;

/** Size of the smallest pieces in a plant seen from afar: of three or four small leaves one large one is left. */
const GRAIN: Partial<Record<number, number>> = {
  [GREEN.fruit]: 1.8, [GREEN.balcony]: 0.55, [GREEN.palm]: 0.8, [GREEN.dry]: 0.8, [GREEN.pine]: 2.2, [GREEN.cypress]: 1.15, [GREEN.olive]: 1.3, [GREEN.lemon]: 1.35,
};

export const coarsePlant = (fine: BufferGeometry): BufferGeometry =>
  coarse(fine, { mark: 'aTrait', grain: (kind) => GRAIN[kind] ?? (kind < BARE ? 1 : 0.26), round: (kind) => kind === GREEN.fruit });

/** From across the water a tree is a few pixels high. The pieces are three times as large, and there are nine times fewer of them. */
const BLOB = 3;
export const distantPlant = (fine: BufferGeometry): BufferGeometry =>
  coarse(fine, { mark: 'aTrait', grain: (kind) => (kind === GREEN.fruit ? 40 : (GRAIN[kind] ?? (kind < BARE ? 1 : 0.2)) * BLOB), round: (kind) => kind === GREEN.fruit });

export function createGreenery(beds: readonly Bed[], sight: Sight, shared: SunUniforms): Greenery {
  const root = new Group();
  const material = greenMaterial(shared);
  const mask = casting(material, SHADE);
  const planted = beds.filter(({ places }) => places.length > 0).map(({ grow, places, reach }) => {
    const fine = grow();
    const flock = flockOf(sight, places, fine, coarsePlant(fine), material, reach, reach === undefined ? distantPlant(fine) : undefined);
    root.add(...flock.meshes);
    return { flock, reach, solid: crowdOf(flock, mask) };
  });
  const leaves = material.uniforms.uLeaves?.value as { dispose(): void };
  const small = planted.filter(({ reach = Infinity }) => reach < SMALL).map(({ flock }) => flock);
  return {
    ...layer(root, material, mask, leaves, ...planted.map(({ flock }) => flock)),
    material,
    solids: planted.map(({ solid }) => solid),
    small: small.flatMap(({ meshes }) => meshes),
    update: (detail) => planted.forEach(({ flock }) => flock.update(detail)),
    thin: (thinned) => small.forEach((flock) => flock.omit(thinned)),
  };
}
