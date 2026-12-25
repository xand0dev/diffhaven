import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type BufferGeometry } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import type { Shown } from '../seams.ts';
import { designOf, DOOR, edgeOf, SIGN } from './architecture.ts';
import { GREEN_FRAGMENT } from './greenery.ts';
import { TWIG } from './leaves.ts';
import { GREEN, Plant } from './plants.ts';

/** The chosen house, the one under the pointer, the one that invites, and one that is letting go. */
const MOST = 6;
/** Here the wall over the name begins. */
const OVER = SIGN[1] + 0.2;
const PETALS = 54;

/**
 * Where a twig of the plant is rooted. A house can have any size, so a root is given in shares of its parts and in metres:
 * across, up and out. \`rise\` is a share of the wall between the name and the edge of the roof, \`deep\` runs from the back of
 * that edge to its front, or is null on the wall itself. The plant reaches its roots one after another, from 0 to 1.
 */
interface Root {
  readonly wall?: number;
  readonly sign?: number;
  readonly edge?: number;
  readonly rise?: number;
  readonly deep?: number | null;
  readonly x?: number;
  readonly y: number;
  readonly z: number;
  readonly order: number;
}

export interface Bloom extends Layer {
  update(shown: Iterable<Shown>, delta: number): void;
}

/** A bougainvillea that climbs around the door of a chosen house, over its name and along the edge of its roof. */
export function createBloom(layout: CityLayout, green: ShaderMaterial, pixels: { value: number }): Bloom {
  const { geometry, vine } = climber();
  const material = new ShaderMaterial({ side: green.side, uniforms: { ...green.uniforms, uPixels: pixels }, vertexShader: VERTEX, fragmentShader: GREEN_FRAGMENT });
  material.alphaToCoverage = true;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const fields = Object.fromEntries((['aHouse', 'aWall', 'aEdge', 'aShown'] as const).map((name) => {
    const attribute = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return [name, attribute];
  }));
  /** The plant takes longer than the light of the pointer: how much of it has grown on each house. */
  const grown = new Map<number, { grown: number; open: number; wanted: number }>();

  return {
    ...layer(mesh, geometry, material, vine),
    update(shown, delta) {
      for (const plant of grown.values()) plant.wanted = 0;
      for (const { index, reach, open } of shown) {
        const plant = grown.get(index) ?? { grown: 0, open: 0, wanted: 0 };
        plant.wanted = reach;
        plant.open = open;
        grown.set(index, plant);
      }
      let count = 0;
      for (const [index, plant] of grown) {
        const pace = plant.wanted > plant.grown ? 1.15 : 2.4;
        plant.grown += Math.max(-delta * pace, Math.min(delta * pace, plant.wanted - plant.grown));
        const parcel = layout.parcels[index];
        if (!parcel || (plant.grown < 0.004 && plant.wanted === 0)) {
          grown.delete(index);
          continue;
        }
        if (count === MOST) continue;
        const design = designOf(parcel);
        const { x, z, width, depth, facing, seed } = parcel;
        const { edge, front, sign } = design;
        fields.aHouse?.setXYZW(count, x, QUAY_Y, z, facing);
        fields.aWall?.setXYZW(count, width, depth * front, edgeOf(parcel, design), width * sign);
        fields.aEdge?.setXYZW(count, width * edge.half, depth * edge.z[0], depth * edge.z[1], seed);
        fields.aShown?.setXYZW(count, plant.grown, plant.open, 0, 0);
        count++;
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (count > 0) for (const field of Object.values(fields)) field.needsUpdate = true;
    },
  };
}

function climber(): { geometry: InstancedBufferGeometry; vine: BufferGeometry } {
  const plant = new Plant(0xb100);
  const random = createRandom(0xb10);
  const shake = (by: number) => (random() * 2 - 1) * by;
  const roots: Root[] = [];
  /** Points of a card. */
  const VERTICES = 4;
  const twig = (root: Root, size: number, flowers: boolean, light: number, up: readonly [number, number, number], normal: readonly [number, number, number]) => {
    plant.card([0, 0, flowers ? 0.1 : 0], up, normal, [size, size], flowers ? TWIG.bracts : TWIG.broad, GREEN.bloom, light, 0.5);
    for (let i = 0; i < VERTICES; i++) roots.push(root);
  };
  /** Leaves lie close to the wall and in the shade of the flowers; the farther out a flower hangs, the more light it gets. */
  const spray = (root: Root, size: number, out: readonly [number, number, number] = [0, 0.25, 1], share = 0.72) => {
    const flowers = random() < share;
    const far = random();
    twig(
      { ...root, z: root.z + (flowers ? 0.04 + 0.24 * far : 0) }, size * (0.7 + 0.55 * random()), flowers, flowers ? 0.52 + 0.48 * far : 0.4 + 0.35 * far,
      [shake(0.9), 0.4 + 0.6 * random(), shake(0.3)], [out[0] + shake(0.35), out[1] + shake(0.35), out[2]],
    );
  };

  for (const side of [-1, 1]) {
    // Up beside the door, thin at the foot.
    for (let i = 0; i < 26; i++) {
      const t = (i + random()) / 26;
      spray({ wall: side * DOOR, x: side * (0.24 + 0.1 * Math.sin(t * 9) + shake(0.05 + 0.1 * t)), y: 0.1 + 2.95 * t, z: 0.07, order: 0.02 + 0.3 * t }, 0.3 + 0.24 * t);
    }
    // Around the ends of the plate, which stays free.
    for (let i = 0; i < 20; i++) {
      const t = (i + random()) / 20;
      const out = Math.min(1, t * 2);
      spray({ wall: side * DOOR * (1 - out), sign: side * out, x: side * (0.24 + 0.02 * out + shake(0.1)), y: SIGN[0] - 0.28 + 0.98 * Math.max(0, t * 1.4 - 0.4), z: 0.09, order: 0.32 + 0.12 * t }, 0.5);
    }
    for (let i = 0; i < 17; i++) {
      const t = (i + random()) / 17;
      spray({ sign: side * (1 - t), x: side * 0.15 + shake(0.12), y: OVER + 0.16 + 0.22 * t + shake(0.16), z: 0.1, order: 0.44 + 0.08 * t }, 0.55);
    }
  }
  // Up the wall between the windows: a stem that wanders, thin here and rich there, with leaves at its rims.
  for (let i = 0; i < 120; i++) {
    const t = ((i + random()) / 120) ** 0.92;
    const rich = 0.16 + 0.72 * Math.max(0, Math.sin(t * 8.2 + 0.9)) ** 1.5 + 0.5 * Math.max(0, t - 0.72);
    const off = shake(1);
    if (random() > 0.45 + rich) continue;
    spray({ rise: t, x: 0.52 * Math.sin(t * 4.6 + 0.5) + 0.16 * Math.sin(t * 13) + off * rich, y: OVER + shake(0.2), z: 0.1, order: 0.5 + 0.26 * t }, 0.62 + 0.3 * rich, undefined, 0.9 - 0.45 * Math.abs(off));
  }
  // Along the edge of the roof: front, sides, back. In some places it hangs down in long tails, in others there is hardly any.
  const along = (count: number, at: (s: number) => { edge: number; deep: number; out: readonly [number, number, number] }, from: number, to: number) => {
    for (let i = 0; i < count; i++) {
      const s = (i + random()) / count;
      const { edge, deep, out } = at(s);
      const tail = Math.max(0, Math.sin(edge * 5.3 + deep * 7.1 + 0.8)) ** 3;
      if (random() > 0.5 + tail) continue;
      const hang = random() ** 1.5 * (0.35 + 1.9 * tail);
      spray(
        { rise: 1, edge, deep, x: out[0] * 0.12 + shake(0.1), y: OVER + 0.16 + shake(0.16) - hang, z: out[2] * 0.12, order: from + (to - from) * Math.abs(s) },
        0.86 - 0.18 * hang, [out[0], 0.5, out[2]], 0.82 - 0.2 * hang,
      );
    }
  };
  for (const side of [-1, 1]) {
    along(52, (s) => ({ edge: side * s, deep: 1, out: [0, 0, 1] }), 0.74, 0.86);
    along(44, (s) => ({ edge: side, deep: 1 - s, out: [side, 0, 0] }), 0.84, 0.94);
    along(30, (s) => ({ edge: side * (1 - s), deep: 0, out: [0, 0, -1] }), 0.92, 1);
  }
  // Loose petals come down in front of an open door.
  for (let i = 0; i < PETALS; i++) {
    const [w, h] = [0.045 + 0.02 * random(), 0.06 + 0.02 * random()];
    plant.card([0, 0, 0], [shake(1), shake(1), shake(1)], [shake(1), 1, shake(1)], [w, h], TWIG.bracts, GREEN.petal, 1, 0);
    const root: Root = { sign: shake(1.1), y: random(), z: 0.25 + 1.5 * random(), order: 2 + random() };
    for (let k = 0; k < VERTICES; k++) roots.push(root);
  }

  const vine = plant.build();
  const geometry = new InstancedBufferGeometry().setIndex(vine.getIndex());
  for (const name of ['position', 'normal', 'uv', 'aTrait']) geometry.setAttribute(name, vine.getAttribute(name));
  geometry.setAttribute('aShare', new BufferAttribute(new Float32Array(roots.flatMap(({ wall = 0, sign = 0, edge = 0, rise = 0 }) => [wall, sign, edge, rise])), 4));
  geometry.setAttribute('aMetres', new BufferAttribute(new Float32Array(roots.flatMap(({ x = 0, y, z, order }) => [x, y, z, order])), 4));
  geometry.setAttribute('aDeep', new BufferAttribute(new Float32Array(roots.map(({ deep }) => deep ?? -1)), 1));
  geometry.instanceCount = 0;
  return { geometry, vine };
}

const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  uniform float uPixels;
  attribute vec3 aTrait;
  attribute vec4 aShare;
  attribute vec4 aMetres;
  attribute float aDeep;
  attribute vec4 aHouse;
  /** Width, place of the front wall, level of the edge and half the plate with the name, in metres. */
  attribute vec4 aWall;
  /** Half the width of the edge, its back and its front, and the seed of the house. */
  attribute vec4 aEdge;
  /** How much has grown, and how far the door is open. */
  attribute vec4 aShown;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vTwig;
  varying vec3 vTrait;
  varying float vTint;
  void main() {
    vTrait = aTrait;
    vTwig = uv;
    vec3 card = position;
    vec3 root = vec3(dot(aShare.xyz, vec3(aWall.x, aWall.w, aEdge.x)) + aMetres.x, aMetres.y + aShare.w * (aWall.z - ${OVER.toFixed(2)}), aMetres.z + (aDeep < 0.0 ? aWall.y : mix(aEdge.y, aEdge.z, aDeep)));
    float size;
    if (aMetres.w > 1.5) {
      // A petal falls, turns, and begins again.
      float t = fract(uTime * 0.085 + aMetres.w * 7.0 + aEdge.w);
      float drift = aMetres.w * 40.0;
      root.y = mix(${(SIGN[1] + 0.5).toFixed(2)}, 0.12, t);
      root.x += 0.35 * sin(t * 9.0 + drift) + t * uWind * 0.8;
      root.z += 0.25 * cos(t * 7.0 + drift);
      float turn = t * 26.0 + drift;
      card.yz = vec2(cos(turn) * card.y - sin(turn) * card.z, sin(turn) * card.y + cos(turn) * card.z);
      card.xz = vec2(cos(turn * 0.7) * card.x - sin(turn * 0.7) * card.z, sin(turn * 0.7) * card.x + cos(turn * 0.7) * card.z);
      size = smoothstep(0.02, 0.4, aShown.y) * smoothstep(0.0, 0.06, t) * step(fract(aMetres.w * 31.0), 0.25 + 0.75 * aShown.y);
    } else {
      size = smoothstep(aMetres.w * 0.84, aMetres.w * 0.84 + 0.13, aShown.x);
      size = size * (1.0 + 0.25 * sin(size * 3.14159));
      float gust = sin(uTime * 1.3 + root.x * 0.9 + aEdge.w * 9.0) * 0.6 + sin(uTime * 3.7 + root.y * 2.1 + root.x * 3.0) * 0.3;
      root += vec3(0.05, 0.015, 0.03) * gust * (0.4 + uWind) * (0.3 + 0.7 * aShare.w);
    }
    vec3 at = vec3(aHouse.x + root.x * aHouse.w, aHouse.y + root.y, aHouse.z + root.z * aHouse.w);
    // Seen from far above, the house in bloom must still stand out.
    float metre = distance(cameraPosition, at) / uPixels;
    size *= aMetres.w > 1.5 ? 1.0 : clamp(metre * 6.5, 1.0, 2.8);
    vec3 turned = vec3(card.x * aHouse.w, card.y, card.z * aHouse.w);
    vWorld = at + turned * size;
    vNormalW = vec3(normal.x * aHouse.w, normal.y, normal.z * aHouse.w);
    vTint = fract(aMetres.w * 91.7);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
