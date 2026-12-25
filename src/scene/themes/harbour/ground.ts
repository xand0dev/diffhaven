import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Bridge, CityLayout, Rect } from '../../../domain/types.ts';
import { bridgeRise, haunch, PILLARS } from '../../../layout/clearance.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_Y } from '../../../layout/metrics.ts';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, MIRROR, type SharedUniforms } from './shading.ts';

/** What a surface is made of. The number travels to the shader with every vertex. */
export const GROUND = { asphalt: 0, paving: 1, quay: 2, deck: 3, rail: 4, line: 5, timber: 6 } as const;
const { asphalt: ASPHALT, paving: PAVING, quay: QUAY, deck: DECK, rail: RAIL, line: LINE, timber: TIMBER } = GROUND;

const CHAMFER = 3.4;
const KERB = 0.09;
const PAVEMENT = 2.1;

/** Collects flat pieces of ground, each with its kind. */
export class Ground {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly kinds: number[] = [];

  quad(corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number], kind: number): void {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...(corners[i] ?? [0, 0, 0]));
      this.normals.push(...normal);
      this.kinds.push(kind);
    }
  }

  slab({ minX, maxX, minZ, maxZ }: Rect, bottom: number, top: number, kind: number, side: number, chamfer = 0): void {
    const c = Math.min(chamfer, (maxX - minX) / 3, (maxZ - minZ) / 3);
    const ring: [number, number][] = c
      ? [
          [minX + c, maxZ], [maxX - c, maxZ], [maxX, maxZ - c], [maxX, minZ + c],
          [maxX - c, minZ], [minX + c, minZ], [minX, minZ + c], [minX, maxZ - c],
        ]
      : [[minX, maxZ], [maxX, maxZ], [maxX, minZ], [minX, minZ]];
    ring.forEach(([x, z], i) => {
      const [nx, nz] = ring[(i + 1) % ring.length] ?? [x, z];
      const length = Math.hypot(nx - x, nz - z);
      // The ring runs counter-clockwise seen from above, so the outside is on the right.
      const outward = [(z - nz) / length, 0, (nx - x) / length] as const;
      this.quad([[x, bottom, z], [nx, bottom, nz], [nx, top, nz], [x, top, z]], outward, side);
    });
    for (let i = 1; i < ring.length - 1; i++) {
      const [a, b, d] = [ring[0], ring[i], ring[i + 1]];
      if (a && b && d) this.quad([[a[0], top, a[1]], [b[0], top, b[1]], [d[0], top, d[1]], [d[0], top, d[1]]], [0, 1, 0], kind);
    }
  }

  /** A round post, or a pillar with as many sides as asked for. */
  pile(x: number, z: number, radius: number, bottom: number, top: number, kind: number, sides = 9): void {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * 2 * Math.PI, ((i + 1) / sides) * 2 * Math.PI];
      const [p, q] = [[x + Math.sin(a) * radius, z + Math.cos(a) * radius], [x + Math.sin(b) * radius, z + Math.cos(b) * radius]] as const;
      this.quad([[p[0], bottom, p[1]], [q[0], bottom, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]], [Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)], kind);
      this.quad([[p[0], top, p[1]], [q[0], top, q[1]], [x, top + radius * 0.25, z], [x, top + radius * 0.25, z]], [0, 1, 0], kind);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(this.kinds), 1));
    return geometry;
  }
}

/** Quays, streets, pavements, piers and bridges. `aKind` tells what a surface is made of. A look may add pieces of its own. */
export function groundGeometry(layout: CityLayout, add: (surface: Ground) => void = () => undefined): BufferGeometry {
  const surface = new Ground();
  for (const island of layout.islands) {
    surface.slab(island.rect, -3, QUAY_Y, ASPHALT, QUAY, CHAMFER);
    for (const { rect } of island.blocks) {
      surface.slab(
        { minX: rect.minX - PAVEMENT, maxX: rect.maxX + PAVEMENT, minZ: rect.minZ - PAVEMENT, maxZ: rect.maxZ + PAVEMENT },
        QUAY_Y - 0.1,
        QUAY_Y + KERB,
        PAVING,
        PAVING,
      );
    }
    quayEdge(surface, island.rect);
  }
  for (const pier of layout.piers) {
    const { x, z } = pier.position;
    const half = PIER_LENGTH / 2;
    const side = PIER_WIDTH / 2;
    surface.slab({ minX: x - side, maxX: x + side, minZ: z - half - 0.4, maxZ: z + half }, QUAY_Y - 0.13, QUAY_Y + 0.02, DECK, TIMBER);
    // Beams under the planks, kerbs along the edges, and piles that stand a little proud of the deck.
    for (const px of [-1, 0, 1]) {
      const at = x + px * (side - 0.3);
      surface.slab({ minX: at - 0.14, maxX: at + 0.14, minZ: z - half, maxZ: z + half - 0.1 }, QUAY_Y - 0.5, QUAY_Y - 0.13, TIMBER, TIMBER);
      if (px !== 0) surface.slab({ minX: x + px * (side - 0.09) - 0.09, maxX: x + px * (side - 0.09) + 0.09, minZ: z - half, maxZ: z + half }, QUAY_Y, QUAY_Y + 0.2, TIMBER, TIMBER);
    }
    for (const px of [-1, 1]) {
      for (let i = 0; i < 4; i++) surface.pile(x + px * (side + 0.12), z - half + 0.6 + (i / 3) * (PIER_LENGTH - 0.9), 0.17, -3, QUAY_Y + (i % 3 === 0 ? 0.95 : 0.34), TIMBER);
    }
  }
  for (const bridge of layout.bridges) addBridge(surface, bridge);
  add(surface);
  return surface.build();
}

export function createGround(layout: CityLayout, shared: SharedUniforms): Layer {
  const geometry = groundGeometry(layout);
  const material = new ShaderMaterial({
    uniforms: shared,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aKind;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vKind;
      void main() {
        vWorld = position;
        vNormalW = normal;
        vKind = aKind;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${AIR}
      ${MIRROR}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vKind;

      /** A net of light such as moving water throws. Two noises cross each other, and where they are equal there is a line. */
      float ripples(vec2 at) {
        vec2 drift = vec2(uTime * 0.16, uTime * 0.11);
        float wide = abs(noise2(at * 1.15 + drift) - noise2(at * 1.15 - drift.yx + 5.0));
        float fine = abs(noise2(at * 2.3 - drift * 1.4 + 11.0) - noise2(at * 2.3 + drift.yx * 1.3 + 3.0));
        return pow(1.0 - min(wide * 2.6, 1.0), 3.0) * 0.65 + pow(1.0 - min(fine * 2.6, 1.0), 3.0) * 0.35;
      }

      /** Stone and joint of a wall, and how rough its face is. */
      vec3 ashlar(vec2 at, float pixel) {
        vec2 block = masonry(at + vec2(0.0, 0.08), vec2(1.24, 0.46), 0.022, pixel);
        // Three grids at odd angles to each other and to the wall: a single one would show as a chequered cloth.
        vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * at + block.y * 30.0;
        vec2 b = mat2(0.28, 0.96, -0.96, 0.28) * at;
        float fine = noise2(mat2(0.6, 0.8, -0.8, 0.6) * at * 31.0) - 0.5;
        return vec3(block, noise2(a * 5.0) * 0.55 + noise2(b * 12.0) * 0.3 + 0.075 + fine * 0.15 * smoothstep(0.02, 0.006, pixel));
      }
      float ashlarHeight(vec3 wall) { return -0.035 * wall.x + wall.z * 0.022; }
      float flagHeight(vec2 at, float joint) { return -0.012 * joint + noise2(at * 6.0) * 0.004; }

      void main() {
        vec3 normal = normalize(vNormalW);
        vec3 dir = normalize(vWorld - cameraPosition);
        vec3 light = domeLight(normal) + streetLight(vWorld) * step(0.4, normal.y) + boatLight(vWorld, normal);
        float fade = exp(-length(vWorld - cameraPosition) * 0.018);
        int kind = int(vKind + 0.5);
        vec3 color;
        if (kind == 0) {
          // Granite setts, laid in running bond. Rain stays only in the low places between them.
          vec2 bond = vWorld.xz / vec2(0.34, 0.2);
          bond.x += mod(floor(bond.y), 2.0) * 0.5;
          vec2 edge = abs(fract(bond) - 0.5);
          float joint = smoothstep(0.5, 0.4, max(edge.x, edge.y));
          float stone = 0.82 + 0.36 * hash1(floor(bond));
          float near = smoothstep(0.11, 0.02, length(fwidth(vWorld.xz)) * 0.7);
          float patches = 0.9 + 0.2 * noise2(vWorld.xz * 0.34);
          vec3 dry = ${ink('asphalt')} * light * patches * mix(1.0, mix(0.55, 1.0, joint) * stone, near);
          float low = noise2(vWorld.xz * 0.16) * 0.7 + noise2(vWorld.xz * 0.6) * 0.3;
          float puddle = smoothstep(0.58, 0.64, low);
          float grazing = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 3.0);
          vec2 tremble = (vec2(noise2(vWorld.xz * 3.0 + uTime * 0.2), noise2(vWorld.xz * 3.0 - uTime * 0.2)) - 0.5) * 0.02;
          vec3 up = normalize(vec3(tremble.x, 1.0, tremble.y));
          vec3 shine = mirrored(vWorld, normalize(reflect(dir, up)));
          // Damp stone has a broad dull sheen; only standing water mirrors.
          color = dry + skyColor(vec3(dir.x, 0.18, dir.z)) * grazing * 0.16;
          color = mix(color, shine, puddle * (0.2 + 0.62 * grazing));
        } else if (kind == 1) {
          float pixel = length(fwidth(vWorld)) * 0.5;
          vec2 flag = abs(normal.y) > 0.5 ? masonry(vWorld.xz, vec2(1.15, 0.78), 0.016, pixel) : vec2(0.0, 0.5);
          vec3 relief = normal;
          if (abs(normal.y) > 0.5 && fade > 0.05) {
            vec2 at = vWorld.xz;
            float far = max(pixel, 0.004);
            vec2 joints = vec2(masonry(at + vec2(far, 0.0), vec2(1.15, 0.78), 0.016, pixel).x, masonry(at + vec2(0.0, far), vec2(1.15, 0.78), 0.016, pixel).x);
            relief = embossed(normal, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), fade * vec3(flagHeight(at, flag.x), flagHeight(at + vec2(far, 0.0), joints.x), flagHeight(at + vec2(0.0, far), joints.y)), far);
          }
          vec3 lit = domeLight(relief) + streetLight(vWorld) + boatLight(vWorld, relief);
          float worn = 0.86 + 0.28 * noise2(vWorld.xz * 0.5);
          color = ${ink('concreteDark')} * 0.66 * lit * worn * mix(0.82, 1.16, flag.y) * (1.0 - 0.45 * flag.x);
          // Wet stone: a dull sheen everywhere, a clear picture only in thin standing water.
          float wet = smoothstep(0.5, 0.72, noise2(vWorld.xz * 0.23 + 7.0) * 0.7 + noise2(vWorld.xz * 1.1) * 0.3) * step(0.5, normal.y);
          float grazing = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 4.0);
          vec3 shine = wet > 0.02 ? mirrored(vWorld, normalize(reflect(dir, normalize(mix(relief, vec3(0.0, 1.0, 0.0), wet * 0.8))))) : skyColor(reflect(dir, normal));
          color = mix(color, shine, (0.3 * grazing + wet * (0.08 + 0.5 * grazing)) * abs(normal.y));
        } else if (kind == 2) {
          // Ashlar, dressed by hand: rough faces, tight joints, weed up to the last tide.
          float pixel = length(fwidth(vWorld)) * 0.6;
          bool lying = abs(normal.y) > 0.5;
          vec2 at = lying ? vWorld.xz : vec2(dot(vWorld.xz, vec2(-normal.z, normal.x)), vWorld.y);
          vec3 wall = ashlar(at, pixel);
          vec2 block = wall.xy;
          float rough = wall.z;
          vec3 relief = normal;
          float felt = smoothstep(0.12, 0.02, pixel);
          if (felt > 0.0) {
            float far = max(pixel, 0.004);
            vec3 heights = vec3(ashlarHeight(wall), ashlarHeight(ashlar(at + vec2(far, 0.0), pixel)), ashlarHeight(ashlar(at + vec2(0.0, far), pixel)));
            relief = embossed(normal, lying ? vec3(1.0, 0.0, 0.0) : vec3(-normal.z, 0.0, normal.x), lying ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), heights * felt, far);
          }
          vec3 lit = domeLight(relief) + streetLight(vWorld) + boatLight(vWorld, relief);
          vec3 stone = mix(${ink('concreteDark')}, ${ink('concrete')}, 0.12 + 0.5 * block.y) * (0.72 + 0.36 * rough);
          float wash = vWorld.y + noise2(at * 1.3) * 0.3 + noise2(at * 7.0) * 0.12;
          vec3 weed = mix(vec3(0.012, 0.03, 0.022), vec3(0.04, 0.075, 0.03), noise2(at * vec2(16.0, 3.0)));
          float tide = smoothstep(0.42, 0.78, wash);
          stone = mix(weed, stone * mix(0.5, 1.0, smoothstep(0.7, 1.35, wash)), tide) * (1.0 - 0.62 * block.x);
          // The water throws lamps and moonlight back at the walls, and most of all into the vault of an arch.
          float vault = smoothstep(-0.4, -0.8, normal.y);
          float thrown = mix(exp(-max(vWorld.y, 0.0) * 1.5) * 0.5, 1.0, vault);
          vec3 back = (${ink('amber')} * 0.12 * uLamps + uLight * 0.3 + vec3(0.02, 0.07, 0.075)) * (0.16 + 1.5 * ripples(at)) * thrown;
          color = stone * (lit + back * step(normal.y, 0.5) + boatLight(vWorld, normal) * vault * 0.6);
          // The lower courses never dry.
          float grazing = pow(1.0 - abs(dot(dir, relief)), 3.0);
          color += skyColor(reflect(dir, relief)) * (1.0 - smoothstep(0.5, 1.3, wash)) * (0.05 + 0.4 * grazing);
        } else if (kind == 3 || kind == 6) {
          float pixel = length(fwidth(vWorld)) * 0.6;
          bool flat3 = abs(normal.y) > 0.5;
          // Planks lie across a pier and along nothing else.
          vec2 at = flat3 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
          float number = kind == 3 ? floor(at.y / 0.21) : 0.0;
          float edge = kind == 3 && flat3 ? (0.5 - abs(fract(at.y / 0.21) - 0.5)) * 0.21 : 1.0;
          float gap = (1.0 - smoothstep(0.008, 0.014 + pixel, edge)) * smoothstep(0.16, 0.04, pixel);
          float grain = noise2(kind == 3 ? vec2(at.x * 1.6, at.y * 42.0) + number * 7.0 : vec2(at.x * 30.0, at.y * 1.4));
          float shade = mix(0.78, 1.18, hash1(vec2(number, 3.0))) * (0.8 + 0.4 * grain);
          vec3 relief = embossed(normal, vWorld, (-0.02 * gap + grain * 0.003) * smoothstep(0.1, 0.02, pixel));
          vec3 lit = domeLight(relief) + streetLight(vWorld) + boatLight(vWorld, relief);
          vec3 wood = mix(vec3(0.13, 0.105, 0.085), vec3(0.2, 0.135, 0.09), hash1(vec2(number, 9.0)));
          float dry = smoothstep(0.2, 0.75, vWorld.y + noise2(at * 3.0) * 0.2);
          wood = mix(vec3(0.014, 0.024, 0.018), wood, dry);
          color = wood * lit * shade * (1.0 - 0.75 * gap);
          color = mix(color, skyColor(reflect(dir, relief)), 0.3 * pow(1.0 - clamp(abs(dot(dir, normal)), 0.0, 1.0), 3.0));
        } else if (kind == 4) {
          color = ${ink('coat')} * 0.8 * light + skyColor(reflect(dir, normal)) * 0.06;
        } else {
          color = mix(${ink('amber')}, ${ink('lamp')}, 0.25) * 0.8 * uLamps;
        }
        gl_FragColor = graded(throughAir(color, vWorld));
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}

/** A raised coping stone around the island, open at the bridge heads by being low enough to step over. */
function quayEdge(surface: Ground, rect: Rect): void {
  const w = 0.55;
  const y0 = QUAY_Y - 0.1;
  const y1 = QUAY_Y + 0.14;
  const inner = CHAMFER;
  surface.slab({ minX: rect.minX + inner, maxX: rect.maxX - inner, minZ: rect.maxZ - w, maxZ: rect.maxZ + 0.08 }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.minX + inner, maxX: rect.maxX - inner, minZ: rect.minZ - 0.08, maxZ: rect.minZ + w }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.minX - 0.08, maxX: rect.minX + w, minZ: rect.minZ + inner, maxZ: rect.maxZ - inner }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.maxX - w, maxX: rect.maxX + 0.08, minZ: rect.minZ + inner, maxZ: rect.maxZ - inner }, y0, y1, PAVING, PAVING);
}

const SEGMENTS = 30;
function addBridge(surface: Ground, { a, b, axis, width }: Bridge): void {
  const half = width / 2;
  const flip = axis === 'z';
  const point = (t: number, across: number, lift: number): [number, number, number] => {
    const y = QUAY_Y + bridgeRise(t) + lift;
    return axis === 'x' ? [a.x + (b.x - a.x) * t, y, a.z + across] : [a.x + across, y, a.z + (b.z - a.z) * t];
  };
  const across = (sign: number): [number, number, number] => (axis === 'x' ? [0, 0, sign] : [sign, 0, 0]);
  const strip = (t0: number, t1: number, from: number, to: number, low: readonly [number, number], high: number, top: number, side = top) => {
    const cover = [point(t0, to, high), point(t1, to, high), point(t1, from, high), point(t0, from, high)];
    surface.quad(flip ? cover.reverse() : cover, [0, 1, 0], top);
    const under = [point(t0, to, low[0]), point(t1, to, low[1]), point(t1, from, low[1]), point(t0, from, low[0])];
    surface.quad(under, [0, -1, 0], side);
    for (const [edge, sign] of [[to, 1], [from, -1]] as const) {
      const wall = [point(t0, edge, low[0]), point(t1, edge, low[1]), point(t1, edge, high), point(t0, edge, high)];
      surface.quad((sign > 0) !== flip ? wall : wall.reverse(), across(sign), side);
    }
  };
  for (let i = 0; i < SEGMENTS; i++) {
    const [t0, t1] = [i / SEGMENTS, (i + 1) / SEGMENTS];
    strip(t0, t1, -half + 0.1, half - 0.1, [-haunch(t0), -haunch(t1)], -0.1, PAVING, QUAY);
    // A string course runs along both faces.
    strip(t0, t1, -half, half, [-0.13, -0.13], 0.03, PAVING);
    for (const side of [-1, 1]) {
      const rail = side * (half - 0.1);
      strip(t0, t1, rail - 0.045, rail + 0.045, [1, 1], 1.07, RAIL);
      strip(t0, t1, rail - 0.015, rail + 0.015, [0.55, 0.55], 0.58, RAIL);
      // One lit line runs along each deck edge: the same line as in the interface.
      strip(t0, t1, rail - 0.02, rail + 0.02, [0.06, 0.06], 0.095, LINE);
      for (const post of [t0, (t0 + t1) / 2]) strip(post, post + 0.0022, rail - 0.03, rail + 0.03, [0, 0], 1, RAIL);
    }
  }
  for (const t of PILLARS) {
    const [x, y, z] = point(t, 0, -0.5);
    // A pillar is pointed against the stream and stands on a wider foot.
    for (const [bottom, top, grow] of [[-3, y, 0], [-3, 0.62, 0.34], [y - 0.75, y - 0.5, 0.16]] as const) {
      const [w, d, tip] = [0.62 + grow, half - 0.25 + grow * 0.4, half + 0.55 + grow];
      const outline = [[-w, -d], [0, -tip], [w, -d], [w, d], [0, tip], [-w, d]].map(([along = 0, aside = 0]) => (flip ? [x + aside, z + along] : [x + along, z + aside]) as [number, number]);
      outline.forEach(([px, pz], i) => {
        const [qx, qz] = outline[(i + 1) % outline.length] ?? [px, pz];
        const [nx, nz] = [(px + qx) / 2 - x, (pz + qz) / 2 - z];
        const [tx, tz] = [qx - px, qz - pz];
        const length = Math.hypot(tx, tz);
        const outwards = Math.sign(tz * nx - tx * nz) || 1;
        surface.quad([[px, bottom, pz], [qx, bottom, qz], [qx, top, qz], [px, top, pz]], [(tz / length) * outwards, 0, (-tx / length) * outwards], QUAY);
        surface.quad([[px, top, pz], [qx, top, qz], [x, top, z], [x, top, z]], [0, 1, 0], PAVING);
      });
    }
  }
}
