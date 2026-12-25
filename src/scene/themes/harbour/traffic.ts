import { InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, DoubleSide, Euler, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import type { Layer } from './layer.ts';
import { layer } from './layer.ts';
import { Mold } from './mold.ts';
import type { createCopies, Placement } from './props.ts';
import { AIR, type SharedUniforms } from './shading.ts';
import { bar, STUFF, turned } from './shapes.ts';
import { ink } from './palette.ts';

export interface Traffic extends Layer {
  update(time: number): void;
}

/** One ship's way around the city: metres outside it, where it began, metres a second, and how far the wind lays it over. */
export interface Round {
  readonly out: readonly [x: number, z: number];
  readonly from: number;
  readonly pace: number;
  readonly heel?: number;
  /** Colour of its paint, 0 to 1. */
  readonly tint: number;
}

/** Ships of one kind. */
export interface Line {
  readonly ships: ReturnType<typeof createCopies>;
  readonly rounds: readonly Round[];
}

const GULLS = 26;

/** Two ferries on opposite sides of the bay. */
export const FERRIES: readonly Round[] = [{ out: [175, 165], from: 1.05, pace: 6, tint: 0.5 }, { out: [175, 165], from: 1.05 + Math.PI, pace: 6, tint: 0.1 }];
/** The copies that a line needs. Where they are changes in every frame. */
export const crewed = (rounds: readonly Round[]): Placement[] => rounds.map(({ tint }) => ({ x: 0, y: 0, z: 0, tint }));

/** What passes by on its own business: ships around the bay, and gulls over the quays. */
export function createTraffic({ bounds }: CityLayout, lines: readonly Line[], gulls: Layer): Traffic {
  const [cx, cz] = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const root = new Group();
  root.add(...lines.map(({ ships }) => ships.object), gulls.object);
  const [matrix, place, turn, one, angles] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(1, 1, 1), new Euler()];
  return {
    object: root,
    update(time) {
      for (const { ships, rounds } of lines) {
        const mesh = ships.object;
        rounds.forEach(({ out, from, pace, heel = 0 }, i) => {
          const [rx, rz] = [cx - bounds.minX + out[0], cz - bounds.minZ + out[1]];
          // The pace stays the same, whatever the size of the bay.
          const way = from + (time * pace) / Math.max(rx, rz);
          const ahead = Math.sign(pace);
          place.set(cx + Math.cos(way) * rx, Math.sin(time * 0.5 + i) * 0.12, cz + Math.sin(way) * rz);
          turn.setFromEuler(angles.set(0, Math.atan2(-Math.sin(way) * rx * ahead, Math.cos(way) * rz * ahead), heel + Math.sin(time * 0.4 + i * 2) * (0.008 + Math.abs(heel) * 0.16)));
          mesh.setMatrixAt(i, matrix.compose(place, turn, one));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const { ships } of lines) ships.dispose();
      gulls.dispose();
      root.removeFromParent();
    },
  };
}

/** Forty metres of ferry with three lit decks. The bow points along +z. */
export function steamer(hull: number = STUFF.dark): Mold {
  const mold = new Mold();
  const at = (t: number, v: number, side: number): readonly [number, number, number] => {
    const bow = Math.max(0, (t - 0.72) / 0.28);
    const stern = Math.max(0, (0.12 - t) / 0.12);
    return [side * 4.6 * (1 - bow ** 2) * (1 - 0.35 * stern ** 2) * (0.82 + 0.18 * v), -1 + v * (3.6 + bow * 0.9), -20 + 40 * t + bow * v * 1.8];
  };
  for (const side of [1, -1]) {
    for (const [from, to, part] of [[0, 0.42, STUFF.signal], [0.42, 1, hull]] as const) {
      mold.skin(Array.from({ length: 25 }, (_, i) => {
        const row = [0, 1, 2, 3].map((j) => at(i / 24, from + ((to - from) * j) / 3, side));
        return side > 0 ? row.reverse() : row;
      }), part);
    }
  }
  mold.skin(Array.from({ length: 25 }, (_, i) => [at(i / 24, 0.98, 1), at(i / 24, 0.98, -1)]), STUFF.wood);
  for (const [y, half, from, to] of [[2.6, 4.1, -17, 11], [5.1, 3.7, -15, 8.5], [7.6, 2.4, 2, 6.8]] as const) {
    mold.box([-half, half], [y, y + 0.9], [from, to], STUFF.paint);
    mold.box([-half + 0.05, half - 0.05], [y + 0.9, y + 1.9], [from + 0.05, to - 0.05], STUFF.glow);
    for (let z = from; z <= to + 0.01; z += (to - from) / Math.round((to - from) / 1.4)) {
      for (const x of [-half, half]) mold.box([x - 0.06, x + 0.06], [y + 0.9, y + 1.9], [z - 0.2, z + 0.2], STUFF.paint);
    }
    for (let x = -half; x <= half + 0.01; x += (half * 2) / Math.round((half * 2) / 1.4)) {
      for (const z of [from, to]) mold.box([x - 0.2, x + 0.2], [y + 0.9, y + 1.9], [z - 0.06, z + 0.06], STUFF.paint);
    }
    mold.box([-half - 0.5, half + 0.5], [y + 1.9, y + 2.1], [from - 0.8, to + 0.8], STUFF.paint);
  }
  turned(mold, [0, -4], [[7.2, 1.25], [11, 1.05]], STUFF.signal, 16);
  turned(mold, [0, -4], [[10.1, 1.12], [11.2, 1.08], [11.2, 0.8]], STUFF.dark, 16);
  bar(mold, [0, 9.6, 3], [0, 15.5, 2.4], 0.09, STUFF.metal);
  bar(mold, [0, 7, -14], [0, 12.5, -14.5], 0.08, STUFF.metal);
  turned(mold, [0, 2.4], [[15.4, 0.2], [15.8, 0.2]], STUFF.lamp, 8);
  turned(mold, [0, -14.5], [[12.4, 0.18], [12.8, 0.18]], STUFF.lamp, 8);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) mold.box([side * 3.6 - 0.5, side * 3.6 + 0.5], [7.4, 8.2], [-13 + i * 3.4, -10.6 + i * 3.4], STUFF.paint, STUFF.cloth);
  }
  return mold;
}

export function createGulls(layout: CityLayout, shared: SharedUniforms, air = AIR): Layer {
  const random = createRandom(layout.seed ^ 0x6011);
  const geometry = new InstancedBufferGeometry();
  // Body as a slim kite, wings in two joints each. The w of a vertex says how far out on the wing it is.
  const points: number[] = [];
  const quad = (...corners: readonly (readonly [number, number, number])[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) points.push(...(corners[i] ?? [0, 0, 0]));
  };
  quad([-0.07, 0, -0.05], [0, 0.02, -0.34], [0.07, 0, -0.05], [0, 0, 0.3]);
  quad([0, -0.06, -0.05], [0, 0.02, -0.34], [0, 0.07, 0], [0, 0, 0.3]);
  for (const side of [-1, 1]) {
    quad([side * 0.04, 0, -0.09], [side * 0.34, 0, -0.1], [side * 0.36, 0, 0.09], [side * 0.04, 0, 0.12]);
    quad([side * 0.34, 0, -0.1], [side * 0.78, 0, -0.2], [side * 0.66, 0, -0.02], [side * 0.36, 0, 0.09]);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  const orbits = new Float32Array(GULLS * 4);
  const manners = new Float32Array(GULLS * 4);
  for (let i = 0; i < GULLS; i++) {
    const island = layout.islands[Math.floor(random() * layout.islands.length)];
    if (!island) continue;
    const { land: rect } = island;
    orbits.set([(rect.minX + rect.maxX) / 2 + (random() - 0.5) * 50, 9 + random() * 24, rect.maxZ + (random() - 0.4) * 40, 9 + random() * 26], i * 4);
    manners.set([random() * 6.3, (random() < 0.5 ? -1 : 1) * (6 + random() * 4), random() * 6.3, 0.9 + random() * 0.4], i * 4);
  }
  geometry.setAttribute('aOrbit', new InstancedBufferAttribute(orbits, 4));
  geometry.setAttribute('aManner', new InstancedBufferAttribute(manners, 4));
  geometry.instanceCount = GULLS;
  const material = new ShaderMaterial({
    uniforms: shared,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec4 aOrbit;
      attribute vec4 aManner;
      varying vec3 vWorld;
      varying float vTip;
      void main() {
        float way = aManner.x + uTime * aManner.y / aOrbit.w;
        // A few strokes, then a long glide.
        float effort = smoothstep(-0.1, 0.5, sin(uTime * 0.45 + aManner.z));
        float stroke = sin(uTime * 9.0 + aManner.z * 7.0) * effort;
        vec3 p = position * aManner.w;
        float out1 = abs(position.x);
        p.y += out1 * (0.22 + 0.75 * stroke) - max(out1 - 0.35, 0.0) * (0.55 + 0.7 * stroke);
        float bank = -sign(aManner.y) * 0.45;
        p.xy = vec2(cos(bank) * p.x - sin(bank) * p.y, sin(bank) * p.x + cos(bank) * p.y);
        vec2 ahead = vec2(-sin(way), cos(way)) * sign(aManner.y);
        vec2 aside = vec2(ahead.y, -ahead.x);
        vWorld = vec3(aOrbit.x + cos(way) * aOrbit.w, aOrbit.y + sin(uTime * 0.3 + aManner.z) * 2.0, aOrbit.z + sin(way) * aOrbit.w * 0.7);
        vWorld += vec3(aside.x * p.x + ahead.x * p.z, p.y, aside.y * p.x + ahead.y * p.z);
        vTip = smoothstep(0.6, 0.72, out1);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${air}
      varying vec3 vWorld;
      varying float vTip;
      void main() {
        vec3 color = mix(${ink('paper')} * 0.75, vec3(0.03), vTip) * (domeLight(vec3(0.0, 0.4, 0.0)) * 1.3 + streetLight(vWorld) * 2.0);
        gl_FragColor = graded(throughAir(color, vWorld));
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}
