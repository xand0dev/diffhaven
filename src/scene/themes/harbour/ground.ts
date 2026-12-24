import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Bridge, CityLayout, Rect } from '../../../domain/types.ts';
import { bridgeRise } from '../../../layout/clearance.ts';
import { PIER_LENGTH, PIER_WIDTH, QUAY_Y } from '../../../layout/metrics.ts';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, MIRROR, type SharedUniforms } from './shading.ts';

/** What a surface is made of. */
const ASPHALT = 0;
const PAVING = 1;
const QUAY = 2;
const DECK = 3;
const RAIL = 4;
const LINE = 5;

const CHAMFER = 3.4;
const KERB = 0.09;
const PAVEMENT = 2.1;

class Surface {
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

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(this.kinds), 1));
    return geometry;
  }
}

/** Quays, streets, pavements, piers and bridges in one draw call. */
export function createGround(layout: CityLayout, shared: SharedUniforms): Layer {
  const surface = new Surface();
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
    surface.slab({ minX: x - PIER_WIDTH / 2, maxX: x + PIER_WIDTH / 2, minZ: z - half - 0.4, maxZ: z + half }, QUAY_Y - 0.5, QUAY_Y + 0.02, DECK, RAIL);
    for (const px of [-1, 1]) {
      for (const pz of [-0.5, 0.75]) {
        const [cx, cz] = [x + px * (PIER_WIDTH / 2 - 0.35), z + pz * half];
        surface.slab({ minX: cx - 0.2, maxX: cx + 0.2, minZ: cz - 0.2, maxZ: cz + 0.2 }, -3, QUAY_Y - 0.4, RAIL, RAIL);
      }
    }
  }
  for (const bridge of layout.bridges) addBridge(surface, bridge);

  const geometry = surface.build();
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
          float near = exp(-length(vWorld - cameraPosition) * 0.05);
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
          vec2 slab = fract(vWorld.xz / 1.15);
          vec2 joint = smoothstep(0.0, 0.03, slab) * smoothstep(0.0, 0.03, 1.0 - slab);
          float tile = 0.9 + 0.16 * hash1(floor(vWorld.xz / 1.15));
          float seam = mix(1.0, mix(0.68, 1.0, joint.x * joint.y) * tile, fade);
          color = ${ink('concreteDark')} * 0.62 * light * seam;
          float grazing = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 4.0);
          color = mix(color, skyColor(reflect(dir, normal)), 0.3 * grazing * abs(normal.y));
        } else if (kind == 2) {
          float tide = smoothstep(0.1, 0.6, vWorld.y + noise2(vWorld.xz * 0.8) * 0.25);
          float course = mix(1.0, 0.86 + 0.14 * step(0.06, fract((vWorld.x + vWorld.z) / 3.2)), fade);
          color = mix(${ink('concreteDark')} * 0.2, ${ink('concrete')} * 0.62, tide) * light * course;
        } else if (kind == 3) {
          float plank = 0.82 + 0.26 * hash1(vec2(floor((abs(normal.y) > 0.5 ? vWorld.z : vWorld.x) / 0.24), 3.0));
          color = ${ink('rust')} * 0.62 * light * mix(1.0, plank, fade);
          color = mix(color, skyColor(reflect(dir, normal)), 0.22 * pow(1.0 - clamp(-dir.y, 0.0, 1.0), 3.0));
        } else if (kind == 4) {
          color = ${ink('verdigris')} * 0.55 * light;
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
function quayEdge(surface: Surface, rect: Rect): void {
  const w = 0.55;
  const y0 = QUAY_Y - 0.1;
  const y1 = QUAY_Y + 0.14;
  const inner = CHAMFER;
  surface.slab({ minX: rect.minX + inner, maxX: rect.maxX - inner, minZ: rect.maxZ - w, maxZ: rect.maxZ + 0.08 }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.minX + inner, maxX: rect.maxX - inner, minZ: rect.minZ - 0.08, maxZ: rect.minZ + w }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.minX - 0.08, maxX: rect.minX + w, minZ: rect.minZ + inner, maxZ: rect.maxZ - inner }, y0, y1, PAVING, PAVING);
  surface.slab({ minX: rect.maxX - w, maxX: rect.maxX + 0.08, minZ: rect.minZ + inner, maxZ: rect.maxZ - inner }, y0, y1, PAVING, PAVING);
}

const SEGMENTS = 16;

function addBridge(surface: Surface, { a, b, axis, width }: Bridge): void {
  const half = width / 2;
  const point = (t: number, across: number, lift: number): [number, number, number] => {
    const y = QUAY_Y + bridgeRise(t) + lift;
    return axis === 'x' ? [a.x + (b.x - a.x) * t, y, a.z + across] : [a.x + across, y, a.z + (b.z - a.z) * t];
  };
  const across = (sign: number): [number, number, number] => (axis === 'x' ? [0, 0, sign] : [sign, 0, 0]);
  const strip = (t0: number, t1: number, from: number, to: number, low: number, high: number, kind: number) => {
    const flip = axis === 'z';
    const top = [point(t0, to, high), point(t1, to, high), point(t1, from, high), point(t0, from, high)];
    surface.quad(flip ? top.reverse() : top, [0, 1, 0], kind);
    for (const [edge, sign] of [[to, 1], [from, -1]] as const) {
      const wall = [point(t0, edge, low), point(t1, edge, low), point(t1, edge, high), point(t0, edge, high)];
      surface.quad((sign > 0) !== flip ? wall : wall.reverse(), across(sign), kind);
    }
  };
  for (let i = 0; i < SEGMENTS; i++) {
    const [t0, t1] = [i / SEGMENTS, (i + 1) / SEGMENTS];
    strip(t0, t1, -half, half, -0.42, 0.03, DECK);
    for (const side of [-1, 1]) {
      const rail = side * (half - 0.08);
      strip(t0, t1, rail - 0.05, rail + 0.05, 0.98, 1.06, RAIL);
      // One lit line runs along each deck edge: the same line as in the interface.
      strip(t0, t1, rail - 0.03, rail + 0.03, 0.05, 0.1, LINE);
      const post = t0 + 0.004;
      strip(post, post + 0.004, rail - 0.04, rail + 0.04, 0, 1, RAIL);
    }
  }
  const pillars = [0.33, 0.67];
  for (const t of pillars) {
    const [x, y, z] = point(t, 0, -0.4);
    const [w, d] = axis === 'x' ? [0.5, half * 0.8] : [half * 0.8, 0.5];
    surface.slab({ minX: x - w, maxX: x + w, minZ: z - d, maxZ: z + d }, -3, y, QUAY, QUAY);
  }
}
