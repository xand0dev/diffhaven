import { DoubleSide, ShaderMaterial } from 'three';
import type { CityLayout, Island, Rect } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import { GROUND, groundGeometry, type Ground } from '../harbour/ground.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { cut, laidOut } from '../pieces.ts';
import { CAUSTICS } from './caustics.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { ink } from './palette.ts';
import { casting, type Solid } from './shadows.ts';

const { earth: EARTH, edging: EDGING } = GROUND;

/** The gardens behind the houses: one bed for each block that has two rows of them. */
export function gardensOf(blocks: Island['blocks']): Rect[] {
  return blocks.flatMap(({ garden }) => garden ?? []);
}

function plant(surface: Ground, layout: CityLayout): void {
  for (const bed of layout.islands.flatMap(({ blocks }) => gardensOf(blocks))) {
    const { minX, maxX, minZ, maxZ } = bed;
    surface.slab(bed, QUAY_Y, QUAY_Y + 0.24, EARTH, EDGING);
    for (const [x0, x1, z0, z1] of [[minX, maxX, minZ, minZ + 0.22], [minX, maxX, maxZ - 0.22, maxZ], [minX, minX + 0.22, minZ, maxZ], [maxX - 0.22, maxX, minZ, maxZ]] as const) {
      surface.slab({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, QUAY_Y, QUAY_Y + 0.34, EDGING, EDGING);
    }
  }
}

/** Limestone polished by feet, quays of the same stone, bleached planks, and gardens. */
export function createGround(layout: CityLayout, shared: SunUniforms): Layer & Solid {
  const pieces = cut(groundGeometry(layout, (surface) => plant(surface, layout)));
  const material = new ShaderMaterial({ uniforms: shared, side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  return { ...layer(laidOut(pieces, material), ...pieces, material), casters: [laidOut(pieces, casting(material))] };
}

const VERTEX = /* glsl */ `
  attribute vec2 aKind;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vKind;
  varying float vTone;
  void main() {
    vWorld = position;
    vNormalW = normal;
    vKind = aKind.x;
    vTone = aKind.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${DAYLIGHT}
  ${CAUSTICS}
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vKind;
  varying float vTone;

  float layers(vec2 p) { return noise2(p) * 0.55 + noise2(p * 2.13 + 7.3) * 0.28 + noise2(p * 4.37 - 3.1) * 0.17; }

  /** What each quarter is paved with: warm limestone, white lava under lime, honey stone, black basalt of the volcano, pale trachyte. */
  vec3 quarry(int tone) {
    if (tone == 1) return vec3(1.05, 1.07, 1.1);
    if (tone == 2) return vec3(1.02, 0.84, 0.56);
    if (tone == 3) return vec3(0.27, 0.275, 0.3);
    if (tone == 4) return vec3(0.7, 0.62, 0.61);
    return vec3(0.96, 0.78, 0.62);
  }

  struct Slab { vec2 stone; float worn; float grit; float height; };
  /** Slabs that generations have walked smooth. */
  Slab slabAt(vec2 at, vec2 size, vec2 wide, float pixel) {
    Slab slab;
    vec2 wobble = vec2(noise2(at * 1.7), noise2(at * 1.7 + 9.0)) * 0.03;
    slab.stone = masonry(at + wobble, size, 0.02, wide);
    slab.worn = layers(at * 0.9);
    slab.grit = noise2(at * 26.0) * smoothstep(0.02, 0.004, pixel);
    slab.height = -0.014 * slab.stone.x + (slab.stone.y - 0.5) * 0.006 * (1.0 - slab.stone.x) + slab.worn * 0.004 + slab.grit * 0.0012;
    return slab;
  }

  struct Block { vec2 stone; float rough; float pits; float height; };
  /** Tufa, sawn by hand and eaten by salt. */
  Block blockAt(vec2 at, float pixel) {
    Block block;
    vec2 wobble = vec2(noise2(at * 1.1), noise2(at * 1.1 + 5.0)) * 0.07;
    block.stone = masonry(at + wobble + vec2(0.0, 0.08), vec2(1.18, 0.47), 0.03, pixel);
    block.rough = layers(at * 4.2 + block.stone.y * 30.0);
    block.pits = smoothstep(0.7, 0.92, noise2(at * vec2(17.0, 23.0) + noise2(at * 5.0) * 3.0)) * smoothstep(0.03, 0.008, pixel);
    block.height = (-0.045 * block.stone.x + (block.rough * 0.03 - block.pits * 0.012) * (1.0 - block.stone.x)) * smoothstep(0.2, 0.03, pixel);
    return block;
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 dir = normalize(vWorld - cameraPosition);
    float pixel = length(fwidth(vWorld)) * 0.55;
    int kind = int(vKind + 0.5);
    int tone = int(vTone + 0.5);
    vec3 color = ${ink('limestone')};
    float height = 0.0;
    float gloss = 0.0;
    bool flat1 = abs(normal.y) > 0.5;
    float broad = layers(vWorld.xz * 0.12);
    // Axes of the pattern on this surface, and the distance over which its slope is measured.
    vec3 u = flat1 ? vec3(1.0, 0.0, 0.0) : vec3(-normal.z, 0.0, normal.x);
    vec3 v = flat1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    float far = max(pixel, 0.004);
    vec3 relief = normal;
    bool cut = false;

    if (kind == ${GROUND.asphalt} || kind == ${GROUND.paving} || kind == ${GROUND.plaza}) {
      // The middle of a stone shines, the joints hold sand and here and there a tuft.
      bool street = kind == ${GROUND.asphalt};
      bool plaza = kind == ${GROUND.plaza};
      vec2 size = street ? vec2(0.96, 0.52) : plaza ? vec2(1.3, 1.3) : vec2(0.62, 0.44);
      vec2 at = flat1 ? vWorld.xz : vec2(dot(vWorld.xz, u.xz), vWorld.y);
      vec2 wide = flat1 ? fwidth(vWorld.xz) * 0.75 : vec2(pixel);
      Slab here = slabAt(at, size, wide, pixel);
      vec2 slab = here.stone;
      float stone = slab.y;
      float worn = here.worn;
      float grit = here.grit;
      vec3 pale = mix(${ink('paving')}, ${ink('limestone')}, 0.1 + 0.5 * hash1(vec2(stone, 3.0)));
      color = pale * mix(0.8, 0.96, stone) * (street ? 1.0 : 0.9) * quarry(tone);
      if (plaza) {
        // Bands of a second stone cross the square, the way the squares of the south are laid.
        vec2 band = abs(fract(vWorld.xz / 7.8) - 0.5) * 7.8;
        float line = smoothstep(0.34 + pixel, 0.34 - pixel, min(band.x, band.y));
        vec3 other = tone == 3 ? ${ink('limestone')} * 0.86 : vec3(0.33, 0.3, 0.29);
        color = mix(color, other * mix(0.85, 1.0, stone), line * 0.85);
      }
      color *= 0.82 + 0.3 * broad;
      color *= 0.93 + 0.14 * worn;
      color *= 0.96 + 0.08 * grit;
      float moss = smoothstep(0.62, 0.8, layers(vWorld.xz * 0.35 + 4.0)) * step(0.5, normal.y);
      // On the white islands the joints are limed every spring.
      vec3 joint = mix(tone == 1 ? vec3(0.86, 0.87, 0.86) : tone == 3 ? vec3(0.13, 0.12, 0.115) : vec3(0.3, 0.235, 0.15), vec3(0.13, 0.18, 0.05), moss * (tone == 1 ? 0.3 : 1.0));
      color = mix(color, joint, slab.x * 0.72);
      color = mix(color, color * vec3(0.72, 0.76, 0.6), moss * 0.25);
      cut = true;
      float felt = smoothstep(0.16, 0.02, pixel);
      if (felt > 0.0) relief = embossed(normal, u, v, felt * vec3(here.height, slabAt(at + vec2(far, 0.0), size, wide, pixel).height, slabAt(at + vec2(0.0, far), size, wide, pixel).height), far);
      gloss = (0.05 + 0.1 * stone) * (1.0 - slab.x) * (street ? 1.0 : 0.5);
    } else if (kind == ${GROUND.quay}) {
      vec2 at = flat1 ? vWorld.xz : vec2(dot(vWorld.xz, u.xz), vWorld.y);
      Block here = blockAt(at, pixel);
      vec2 block = here.stone;
      float rough = here.rough;
      float pits = here.pits;
      cut = true;
      float felt = smoothstep(0.16, 0.02, pixel);
      if (felt > 0.0) relief = embossed(normal, u, v, felt * vec3(here.height, blockAt(at + vec2(far, 0.0), pixel).height, blockAt(at + vec2(0.0, far), pixel).height), far);
      color = mix(${ink('sandstone')}, ${ink('limestone')}, 0.35 + 0.6 * block.y) * (0.66 + 0.4 * rough) * (1.0 - 0.6 * block.x) * (1.0 - 0.28 * pits);
      color *= (0.9 + 0.3 * layers(at * 0.3)) * mix(vec3(1.0), quarry(tone), 0.62);
      // The sea has drawn its own line: dark and wet below, a band of salt above.
      float wash = vWorld.y + noise2(at * 1.3) * 0.26 + noise2(at * 7.0) * 0.1;
      vec3 weed = mix(vec3(0.045, 0.06, 0.03), vec3(0.12, 0.15, 0.04), noise2(at * vec2(14.0, 3.0)));
      float dry = smoothstep(0.3, 0.68, wash);
      color = mix(color, color * 1.18 + 0.03, smoothstep(0.66, 0.84, wash) * smoothstep(1.1, 0.84, wash) * 0.6);
      color = mix(weed, color, dry);
      gloss = (1.0 - dry) * 0.16 + 0.01;
    } else if (kind == ${GROUND.deck} || kind == ${GROUND.timber}) {
      vec2 at = flat1 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
      bool deck = kind == ${GROUND.deck};
      float number = deck ? floor(at.y / 0.21) : 0.0;
      float edge = deck && flat1 ? (0.5 - abs(fract(at.y / 0.21) - 0.5)) * 0.21 : 1.0;
      float gap = (1.0 - smoothstep(0.008, 0.014 + pixel, edge)) * smoothstep(0.16, 0.04, pixel);
      float grain = noise2(deck ? vec2(at.x * 1.6, at.y * 42.0) + number * 7.0 : vec2(at.x * 30.0, at.y * 1.4));
      color = mix(${ink('wood')}, ${ink('bleached')}, 0.35 + 0.55 * hash1(vec2(number, 9.0))) * (0.66 + 0.36 * grain);
      color = mix(color, vec3(0.03, 0.026, 0.02), gap * 0.9);
      color = mix(vec3(0.05, 0.062, 0.035), color, smoothstep(0.15, 0.75, vWorld.y + noise2(at * 3.0) * 0.2));
      height = -0.02 * gap + grain * 0.003;
    } else if (kind == ${GROUND.rail}) {
      color = ${ink('iron')};
      gloss = 0.12;
    } else if (kind == ${GROUND.line}) {
      // Glazed tiles along the edge of a bridge, white and cobalt by turns.
      vec2 tile = vec2(vWorld.x + vWorld.z, vWorld.y) / 0.24;
      color = mix(${ink('majolica')} * 0.86, ${ink('cobalt')}, step(0.5, fract(tile.x * 0.5)));
      gloss = 0.25;
    } else if (kind == ${EARTH}) {
      // A garden nobody waters too much: dry grass, green where the trees give shade, and bare earth.
      float tufts = layers(vWorld.xz * 2.2);
      float green = smoothstep(0.36, 0.66, layers(vWorld.xz * 0.5 + 2.0));
      vec3 straw = mix(vec3(0.5, 0.38, 0.17), vec3(0.34, 0.22, 0.12), noise2(vWorld.xz * 1.1));
      color = mix(straw, mix(vec3(0.16, 0.25, 0.05), vec3(0.3, 0.36, 0.1), tufts), green) * (0.66 + 0.6 * noise2(vWorld.xz * 19.0));
      height = tufts * 0.05 + noise2(vWorld.xz * 19.0) * 0.02;
    } else if (kind == ${GROUND.lawn}) {
      float blades = noise2(vWorld.xz * 21.0);
      float mown = smoothstep(0.45, 0.55, fract((vWorld.x + vWorld.z) / 3.4)) * 0.5 + 0.5;
      float tired = smoothstep(0.5, 0.8, layers(vWorld.xz * 0.3 + 11.0));
      color = mix(mix(vec3(0.13, 0.27, 0.045), vec3(0.22, 0.36, 0.08), mown), vec3(0.44, 0.4, 0.17), tired * 0.6) * (0.72 + 0.5 * blades * smoothstep(0.12, 0.02, pixel) + 0.25 * broad);
      height = blades * 0.03;
    } else if (kind == ${GROUND.sand}) {
      // Dry sand is pale and full of footprints, wet sand is dark and shines.
      float edge = vWorld.y + (layers(vWorld.xz * 0.5) - 0.5) * 0.22;
      float wetness = smoothstep(0.46, 0.2, edge);
      float steps = noise2(vWorld.xz * 2.6) * 0.6 + noise2(vWorld.xz * 6.1) * 0.4;
      vec3 dry = tone == 3 ? vec3(0.2, 0.19, 0.185) : tone == 1 ? vec3(0.9, 0.86, 0.77) : vec3(0.88, 0.74, 0.52);
      color = dry * (0.84 + 0.2 * steps + 0.06 * noise2(vWorld.xz * 37.0) * smoothstep(0.03, 0.006, pixel));
      // Weed and shells lie where the last high water left them.
      color = mix(color, vec3(0.2, 0.15, 0.08), smoothstep(0.05, 0.0, abs(edge - 0.62)) * smoothstep(0.5, 0.75, noise2(vWorld.xz * 3.1)) * 0.7);
      color *= mix(vec3(1.0), vec3(0.56, 0.52, 0.47), wetness);
      height = steps * 0.05 * (1.0 - wetness);
      gloss = wetness * 0.2;
    } else if (kind == ${GROUND.yard}) {
      // Beaten ground where boats are built and goods are stacked: cast slabs, oil, rust, and sand in the corners.
      vec2 slab = masonry(vWorld.xz, vec2(4.6, 4.6), 0.03, pixel);
      float stain = smoothstep(0.62, 0.78, layers(vWorld.xz * 0.42 + 21.0));
      float rust = smoothstep(0.66, 0.8, layers(vWorld.xz * 0.55 - 9.0));
      color = vec3(0.6, 0.57, 0.52) * mix(0.86, 1.04, slab.y) * (0.8 + 0.3 * layers(vWorld.xz * 1.4)) * mix(vec3(1.0), quarry(tone), 0.35);
      color = mix(color, vec3(0.2, 0.18, 0.17), stain * 0.45);
      color = mix(color, vec3(0.46, 0.26, 0.14), rust * 0.35);
      color = mix(color, vec3(0.24, 0.21, 0.17), slab.x * 0.7);
      height = -0.02 * slab.x;
    } else if (kind == ${GROUND.pool}) {
      vec2 tiles = abs(fract(vWorld.xz / 0.5) - 0.5);
      float lattice = smoothstep(0.46, 0.5, max(tiles.x, tiles.y)) * smoothstep(0.1, 0.03, pixel);
      vec2 drift = vec2(uTime * 0.21, -uTime * 0.17);
      height = (noise2(vWorld.xz * 1.9 + drift) + noise2(vWorld.xz * 3.7 - drift)) * 0.035;
      color = mix(vec3(0.03, 0.3, 0.34), vec3(0.1, 0.5, 0.5), 0.3 + 0.3 * lattice) * 0.8;
      gloss = 0.42;
    } else {
      vec2 at = flat1 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
      color = mix(${ink('limestone')}, ${ink('sandstone')}, noise2(at * 2.0)) * (0.7 + 0.3 * layers(at * 5.0));
      height = layers(at * 6.0) * 0.012;
    }

    if (!cut) relief = embossed(normal, vWorld, height * smoothstep(0.16, 0.02, pixel));
    vec3 light = lightAt(vWorld, relief);
    // Shallow water throws a net of light up at the walls of the quay.
    if (kind == ${GROUND.quay} && normal.y < 0.5) light += uLight * thrownLight(vWorld, normal);
    float wet = uRain * step(0.5, normal.y);
    color *= 1.0 - 0.38 * wet;
    color *= light;
    float facing = abs(dot(dir, normal));
    float puddle = wet * smoothstep(0.55, 0.63, layers(vWorld.xz * 0.27 + 3.0));
    float sheen = gloss * (0.1 + 2.4 * pow(1.0 - facing, 4.0)) + wet * 0.08 + puddle * (0.1 + 0.8 * pow(1.0 - facing, 4.0));
    if (sheen > 0.002) color = mix(color, heavens(reflect(dir, normalize(mix(relief, normal, 0.6 + 0.4 * puddle)))) * openness(vWorld, normal), min(sheen, 0.9));
    gl_FragColor = graded(throughAir(color, vWorld));
  }
`;
