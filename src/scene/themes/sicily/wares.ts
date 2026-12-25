import { DoubleSide, Group, ShaderMaterial, type BufferGeometry, type Object3D } from 'three';
import type { Sight } from '../flock.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { coarseWare, flockOf, type Placement } from '../harbour/props.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { choice, ink } from './palette.ts';
import { WARE } from './shapes.ts';
import { casting, crowdOf, type Solid } from './shadows.ts';

/** Boats roll, cloth waves in the wind; what hangs on a line hangs below zero. */
const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  attribute float aPart;
  attribute float aAnchor;
  attribute vec2 aVary;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  varying float vTint;
  varying float vPick;
  void main() {
    vec3 local = position;
    vec3 turned = normal;
    vec3 foot = instanceMatrix[3].xyz;
    float beat = uTime * 0.7 + foot.x;
    float roll = aVary.y * 0.55 * sin(beat * 0.83 + 1.0);
    local.xy += vec2(-roll * local.y, roll * local.x);
    if (aPart > ${WARE.linen - 0.5} && aPart < ${WARE.linen + 0.5}) {
      float loose = max(-position.y, 0.0) * (0.05 + 0.2 * uWind);
      float wave = position.x * 3.1 - uTime * 2.7 + foot.x + foot.z;
      local.z += loose * (sin(wave) + 0.4 * sin(wave * 1.9 + 1.0) + 0.5);
      turned.x -= sign(normal.z) * loose * (3.1 * cos(wave) + 2.4 * cos(wave * 1.9 + 1.0));
    }
    vec4 world = instanceMatrix * vec4(local, 1.0);
    world.y += aVary.y * sin(beat);
    vLocal = position;
    vWorld = world.xyz;
    vNormalW = mat3(instanceMatrix) * turned;
    vPart = aPart;
    vPick = aAnchor;
    vTint = aVary.x;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  ${DAYLIGHT}
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  varying float vTint;
  varying float vPick;
  /** The paint of boats, scooters, chairs and sunshades. */
  ${choice('hueOf', ['cobalt', 'shutterTeal', 'dome', 'lemon', 'shutterBlue', 'shutterGreen', 'sky', 'orange'])}
  ${choice('washOf', ['linen', 'linen', 'sky', 'linen', 'honey', 'linen', 'shutterBlue', 'sage'])}
  ${choice('fruitOf', ['lemon', 'orange', 'dome', 'leaf', 'apricot', 'lemon'])}

  void main() {
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 normal = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
    int part = int(vPart + 0.5);
    float pixel = length(fwidth(vLocal)) * 0.7;
    float near = smoothstep(0.08, 0.01, pixel);
    float mottle = noise2(vLocal.xz * 3.0 + vLocal.y * 2.0 + vTint * 20.0);
    float grain = noise2(vec2((vLocal.x + vLocal.z) * 3.0, vLocal.y * 34.0));
    vec3 hue = hueOf(vTint);
    vec3 other = hueOf(fract(vTint * 3.7 + 0.31));
    vec3 color = ${ink('limestone')};
    float gloss = 0.0;
    float height = 0.0;
    /** How much light comes through from behind. */
    float thin = 0.0;
    vec3 glow = vec3(0.0);

    if (part == ${WARE.paint}) {
      color = ${ink('limewash')} * (0.86 + 0.14 * mottle);
      gloss = 0.05;
    } else if (part == ${WARE.stone}) {
      float rough = noise2(vLocal.xz * 5.3 + vLocal.y * 4.9) * 0.6 + noise2(vLocal.zy * 13.0 + vLocal.x * 7.0) * 0.4;
      height = rough * 0.014 * near;
      color = mix(${ink('sandstone')}, ${ink('limestone')}, 0.4 + 0.6 * mottle) * (0.74 + 0.36 * rough);
    } else if (part == ${WARE.metal} || part == ${WARE.iron}) {
      color = ${ink('iron')} * (0.8 + 0.5 * mottle);
      gloss = 0.1;
    } else if (part == ${WARE.wood}) {
      color = mix(${ink('wood')}, ${ink('bleached')}, 0.15 + 0.6 * vTint) * (0.68 + 0.44 * grain);
    } else if (part == ${WARE.lamp}) {
      color = ${ink('majolica')} * 0.8;
      gloss = 0.3;
      glow = vec3(1.0, 0.72, 0.38) * 1.5 * uLamps;
    } else if (part == ${WARE.glow} || part == ${WARE.glass}) {
      color = vec3(0.04, 0.055, 0.06);
      gloss = 0.7;
      glow = vec3(1.0, 0.66, 0.32) * 0.3 * uLamps * step(vPart, ${WARE.glow + 0.5});
    } else if (part == ${WARE.dark}) {
      color = vec3(0.028);
      gloss = 0.03;
    } else if (part == ${WARE.cloth}) {
      color = ${ink('linen')} * (0.9 + 0.1 * mottle);
      thin = 0.5;
    } else if (part == ${WARE.signal}) {
      color = hue * (0.82 + 0.28 * mottle);
      // Sun and salt take the colour off paint.
      color = mix(color, vec3(dot(color, vec3(0.33))) * 1.5 + 0.06, 0.1 + 0.16 * noise2(vLocal.xy * 7.0 + vLocal.z * 5.0));
      gloss = 0.09;
    } else if (part == ${WARE.awn}) {
      color = mix(hue, ${ink('linen')}, 0.14) * (0.88 + 0.16 * mottle);
      thin = 0.6;
    } else if (part == ${WARE.inner}) {
      color = mix(${ink('sky')}, ${ink('limewash')}, step(0.4, fract(vTint * 5.0))) * (0.72 + 0.24 * grain);
    } else if (part == ${WARE.second}) {
      color = other * (0.84 + 0.24 * mottle);
      gloss = 0.08;
    } else if (part == ${WARE.clay}) {
      color = mix(${ink('terracotta')}, ${ink('tilePale')}, 0.5 * mottle) * (0.8 + 0.3 * noise2(vec2(atan(vLocal.x, vLocal.z) * 3.0, vLocal.y * 22.0)));
    } else if (part == ${WARE.linen}) {
      float pick = fract(vPick * 0.137 + vTint);
      color = washOf(pick);
      float stripes = smoothstep(0.5 - pixel * 4.0, 0.5 + pixel * 4.0, abs(fract(vLocal.x / 0.16) - 0.5) * 2.0);
      if (fract(pick * 7.3) > 0.62) color = mix(color, ${ink('linen')}, stripes);
      color *= 0.86 + 0.14 * noise2(vec2(vLocal.x * 11.0, vLocal.y * 1.6));
      thin = 0.75;
    } else if (part == ${WARE.fruit}) {
      float pick = vPick > 8.5 ? step(0.56, vTint) : vPick;
      color = fruitOf((pick + 0.5) / 6.0) * (0.84 + 0.24 * noise2(vLocal.xy * 40.0));
      gloss = 0.07;
    } else if (part == ${WARE.glaze}) {
      // Tiles of Caltagirone: white glaze, a cobalt star, and yellow where four of them meet.
      vec2 at = (abs(normal.y) > 0.6 ? vLocal.xz : vec2(abs(normal.x) > 0.6 ? vLocal.z : vLocal.x, vLocal.y)) / 0.19;
      vec2 cell = fract(at) - 0.5;
      float r = length(cell);
      float petals = 0.29 + 0.13 * cos(atan(cell.y, cell.x) * 8.0);
      float soft = pixel / 0.19 + 0.02;
      vec3 tile = ${ink('majolica')} * 0.93;
      tile = mix(tile, ${ink('cobalt')}, smoothstep(soft, -soft, r - petals) * smoothstep(-soft, soft, r - 0.12));
      tile = mix(tile, ${ink('lemon')}, max(smoothstep(soft, -soft, r - 0.09), smoothstep(soft, -soft, length(abs(cell) - 0.5) - 0.17)));
      tile = mix(tile, ${ink('shutterTeal')}, smoothstep(soft, -soft, abs(length(abs(cell) - 0.5) - 0.22) - 0.02));
      float joint = smoothstep(0.012 + soft * 0.4, 0.0, 0.5 - max(abs(cell.x), abs(cell.y)));
      color = mix(mix(vec3(0.42, 0.5, 0.56), tile, near * 0.9 + 0.1), vec3(0.5, 0.45, 0.36), joint * near);
      gloss = 0.22;
    } else if (part == ${WARE.check}) {
      vec2 at = abs(normal.y) > 0.6 ? vLocal.xz : vec2(vLocal.x + vLocal.z, vLocal.y);
      vec2 band = step(0.5, fract(at / 0.13));
      color = mix(${ink('linen')}, vTint < 0.5 ? ${ink('dome')} : ${ink('cobalt')}, (band.x + band.y) * 0.5 * smoothstep(0.1, 0.03, pixel) + 0.5 * smoothstep(0.03, 0.1, pixel) * 0.8);
      thin = 0.3;
    } else if (part == ${WARE.net}) {
      vec2 at = vec2(vLocal.x + vLocal.y * 0.6, vLocal.z - vLocal.y * 0.6) / 0.045;
      vec2 cell = abs(fract(vec2(at.x + at.y, at.x - at.y) * 0.5) - 0.5);
      float knot = smoothstep(0.28, 0.44, max(cell.x, cell.y));
      color = mix(vec3(0.06, 0.12, 0.11), mix(vec3(0.1, 0.36, 0.33), vec3(0.62, 0.36, 0.12), step(0.5, vTint)), mix(0.6, knot, near)) * (0.6 + 0.6 * mottle);
      height = knot * 0.01 * near;
    } else if (part == ${WARE.straw}) {
      color = mix(${ink('sandstone')}, ${ink('honey')}, 0.5 + 0.5 * sin((vLocal.x + vLocal.z) * 160.0) * near) * 0.82;
    } else if (part == ${WARE.chrome}) {
      color = vec3(0.14);
      gloss = 1.0;
    } else if (part == ${WARE.fur}) {
      vec3 coat = vTint < 0.3 ? vec3(0.62, 0.3, 0.1) : vTint < 0.5 ? vec3(0.03) : vTint < 0.75 ? vec3(0.75, 0.7, 0.62) : vec3(0.26, 0.25, 0.24);
      float stripes = smoothstep(0.1, 0.5, sin(vLocal.y * 90.0 + vLocal.z * 30.0));
      color = coat * mix(1.0, 0.66, stripes * step(vTint, 0.3) + stripes * step(0.75, vTint));
      color = mix(color, vec3(0.8, 0.76, 0.7), step(0.55, noise2(vLocal.xy * 9.0 + vTint * 40.0)) * 0.6);
    } else if (part == ${WARE.lava}) {
      float rough = noise2(vLocal.xz * 0.9 + vLocal.y * 0.8) * 0.5 + noise2(vLocal.zy * 2.7 + vLocal.x) * 0.3 + noise2(vLocal.xz * 7.0 + vLocal.y * 5.0) * 0.2;
      height = rough * 0.3 * smoothstep(0.4, 0.05, pixel);
      color = ${ink('lava')} * (0.55 + 0.9 * rough) * (0.8 + 0.4 * vPick);
      // Pale marl on the shoulders, scrub that lives on salt and air, and a black belt where the sea reaches.
      float ledge = smoothstep(0.5, 0.9, normal.y);
      float marl = smoothstep(0.38, 0.62, noise2(vLocal.xz * 0.13 + vLocal.y * 0.07 + 3.0)) * smoothstep(4.0, 17.0, vWorld.y);
      color = mix(color, ${ink('sandstone')} * (0.55 + 0.55 * rough) * (0.85 + 0.3 * vPick), marl * 0.8);
      color = mix(color, mix(vec3(0.07, 0.11, 0.03), vec3(0.26, 0.27, 0.09), rough), max(ledge, 0.35 * smoothstep(0.55, 0.75, noise2(vLocal.xy * 0.4 + 5.0))) * smoothstep(5.0, 13.0, vWorld.y) * step(0.24, vPick) * 0.9);
      color = mix(vec3(0.03, 0.036, 0.02), color, smoothstep(0.5, 1.6, vWorld.y + rough * 0.6));
      float swash = 0.32 + 0.28 * sin(uTime * 0.9 + vLocal.x * 0.17) + 0.22 * noise2(vLocal.xz * 1.3 + uTime * 0.3);
      color = mix(color, ${ink('foam')} * 0.85, smoothstep(swash + 0.12, swash - 0.12, vWorld.y));
    } else if (part == ${WARE.water}) {
      vec2 at = vLocal.xz * 5.0;
      float ripple = noise2(at + vec2(uTime * 0.9, uTime * 0.5)) + noise2(at * 1.7 - vec2(uTime * 0.6, uTime * 1.1));
      height = ripple * 0.02;
      color = mix(vec3(0.05, 0.3, 0.32), vec3(0.4, 0.78, 0.74), smoothstep(0.8, 1.5, ripple));
      gloss = 0.35;
    }
    normal = embossed(normal, vWorld, height);
    vec3 lit = color * (shade(vWorld, normal) + uLight * sunAt(vWorld, normal));
    if (thin > 0.0) {
      float behind = -dot(normal, uKey);
      if (behind > 0.0) lit += color * color * uLight * thin * (0.3 + 0.5 * behind) * sunlit(vWorld, -normal);
    }
    if (gloss > 0.0) {
      float facing = clamp(-dot(view, normal), 0.0, 1.0);
      vec3 bounce = reflect(view, normal);
      vec3 seen = heavens(vec3(bounce.x, abs(bounce.y), bounce.z)) * mix(0.35, 1.0, smoothstep(-0.2, 0.2, bounce.y));
      float spark = pow(max(dot(bounce, uKey), 0.0), 180.0) * sunlit(vWorld, normal);
      lit += (seen + uLight * spark * 6.0) * mix(gloss * (0.25 + 3.0 * pow(1.0 - facing, 4.0)), 0.8, step(0.99, gloss));
    }
    gl_FragColor = graded(throughAir(lit + glow, vWorld));
  }
`;

/** A number of equal things: what they look like, where they are, and from how far away they can be made out. */
export interface Ware {
  readonly kind: string;
  readonly shape: () => BufferGeometry;
  readonly places: readonly Placement[];
  readonly reach?: number;
  /** Too small to be missed on the water or on the hull of the boat. */
  readonly small?: boolean;
}

export interface Wares extends Layer {
  readonly material: ShaderMaterial;
  readonly solids: readonly Solid[];
  readonly small: readonly Object3D[];
  /** Draws what is in view, finely up to `detail` metres. */
  update(detail: number): void;
  thin(thinned: boolean): void;
}

/** Everything that people have carried out into the sun, one or two draw calls for each kind of thing. */
export function createWares(wares: readonly Ware[], sight: Sight, shared: SunUniforms): Wares {
  const root = new Group();
  const material = new ShaderMaterial({ side: DoubleSide, uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const mask = casting(material);
  const laid = wares.filter(({ places }) => places.length > 0).map(({ shape, places, reach, small = false }) => {
    const fine = shape();
    const flock = flockOf(sight, places, fine, coarseWare(fine), material, reach);
    root.add(...flock.meshes);
    return { flock, small, solid: crowdOf(flock, mask) };
  });
  return {
    ...layer(root, material, mask, ...laid.map(({ flock }) => flock)),
    material,
    solids: laid.map(({ solid }) => solid),
    small: laid.filter(({ small }) => small).flatMap(({ flock }) => flock.meshes),
    update: (detail) => laid.forEach(({ flock }) => flock.update(detail)),
    thin: (thinned) => laid.forEach(({ flock, small }) => small && flock.omit(thinned)),
  };
}
