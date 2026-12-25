import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, ShaderMaterial } from 'three';
import { PERSON, type PeopleBuffer } from '../../../simulation/people.ts';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

/** Which joint moves a vertex. Numbers above the lantern belong to things that not everybody wears. */
export const LIMB = { body: 0, leftLeg: 1, rightLeg: 2, leftArm: 3, rightArm: 4, lantern: 5 } as const;

/** What people wear in a climate. */
export interface Wardrobe {
  readonly air: string;
  readonly figure: () => BufferGeometry;
  /** `float worn(float limb, float tint)`: whether the person with this number wears a thing at all. */
  readonly worn: string;
  /** `vec3 clothed(float limb, vec3 at, float tint, vec3 light)`: a part of a person in this light. */
  readonly cloth: string;
  /** What the courier carries, in linear light. */
  readonly carried: string;
}

const COATS: Wardrobe = {
  air: AIR,
  figure: coated,
  worn: 'float worn(float limb, float tint) { return 1.0; }',
  cloth: /* glsl */ `
    vec3 clothed(float limb, vec3 at, float tint, vec3 light) {
      vec3 coat = mix(${ink('coat')}, mix(${ink('rust')}, ${ink('mist')}, step(0.6, fract(tint * 5.0))), step(0.5, tint));
      vec3 cloth = at.y > 1.61 ? ${ink('smokeGlass')} * 1.4 : at.y > 1.47 ? ${ink('horizon')} * 0.5 : limb > 0.5 && limb < 2.5 ? ${ink('smokeGlass')} * 1.3 : coat * 0.7;
      return cloth * light;
    }
  `,
  carried: `${ink('amber')} * 1.7`,
};

export interface People extends Layer {
  set(buffer: PeopleBuffer): void;
}

/** Everyone on the street, in one draw call. Legs and arms swing in the vertex shader. */
export function createPeople(shared: SharedUniforms, { air, figure: shape, worn, cloth, carried } = COATS): People {
  const geometry = new InstancedBufferGeometry();
  const figure = shape();
  for (const name of ['position', 'normal', 'aLimb']) geometry.setAttribute(name, figure.getAttribute(name));
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    uniforms: shared,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aLimb;
      attribute vec4 aPlace;
      attribute vec4 aState;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vPart;
      varying float vTint;
      varying vec3 vAt;
      ${worn}
      vec2 turn(vec2 v, float a) { float c = cos(a); float s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
      void main() {
        vec3 p = position;
        vec3 n = normal;
        float phase = aState.x;
        float gait = aState.y;
        float presence = aState.z;
        float light = aState.w;
        float swing = 0.0;
        float joint = 0.0;
        if (aLimb > 0.5 && aLimb < 1.5) { swing = sin(phase) * 0.52; joint = 0.86; }
        else if (aLimb > 1.5 && aLimb < 2.5) { swing = -sin(phase) * 0.52; joint = 0.86; }
        else if (aLimb > 2.5 && aLimb < 3.5) { swing = -sin(phase) * 0.42; joint = 1.42; }
        else if (aLimb > 3.5 && aLimb < 5.5) { swing = light > 0.5 ? -0.5 : sin(phase) * 0.42; joint = 1.42; }
        if (joint > 0.0) {
          float reach = light > 0.5 && aLimb > 3.5 ? 1.0 : gait;
          p.yz = turn(p.yz - vec2(joint, 0.0), swing * reach) + vec2(joint, 0.0);
          n.yz = turn(n.yz, swing * reach);
        }
        // The body rises over the standing leg and leans into the walk.
        p.y += abs(cos(phase)) * 0.045 * gait;
        p.z += p.y * 0.05 * gait;
        bool carried = aLimb > 4.5 && aLimb < 5.5;
        if (carried && light < 0.5) p = vec3(0.0);
        if (carried && light > 1.5) p = (p - vec3(-0.25, 0.8, 0.36)) * 1.35 + vec3(-0.25, 0.8, 0.36);
        vTint = light > 1.5 ? 0.1 : fract(float(gl_InstanceID) * 0.618);
        if (aLimb > 5.5 && worn(aLimb, vTint) < 0.5) p = vec3(0.0, 1.0, 0.0);
        p *= presence * mix(1.0, 1.06, step(1.5, light));
        float c = cos(aPlace.w);
        float s = sin(aPlace.w);
        vWorld = aPlace.xyz + vec3(c * p.x + s * p.z, p.y + 0.09, -s * p.x + c * p.z);
        vNormalW = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
        vPart = aLimb;
        vAt = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${air}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vPart;
      varying float vTint;
      varying vec3 vAt;
      ${cloth}
      void main() {
        vec3 normal = normalize(vNormalW);
        vec3 light = shade(vWorld, normal) + uLight * sunAt(vWorld, normal) + ${ink('lamp')} * 0.05 * uLamps + boatLight(vWorld, normal);
        if (vPart > 4.5 && vPart < 5.5) {
          gl_FragColor = graded(${carried});
          return;
        }
        gl_FragColor = graded(throughAir(clothed(vPart, vAt, vTint, light), vWorld));
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { ...layer(mesh, geometry, material, figure), set: forEveryone(geometry) };
}

/** Draws a geometry once for each person: `aPlace` is where they stand and look, `aState` their step, gait, presence and lantern. */
export function forEveryone(geometry: InstancedBufferGeometry): (buffer: PeopleBuffer) => void {
  let bound: PeopleBuffer | null = null;
  let source: InstancedInterleavedBuffer | null = null;
  return (buffer) => {
    if (bound !== buffer) {
      bound = buffer;
      source = new InstancedInterleavedBuffer(buffer.data, PERSON.stride, 1);
      source.setUsage(DynamicDrawUsage);
      geometry.setAttribute('aPlace', new InterleavedBufferAttribute(source, 4, PERSON.x));
      geometry.setAttribute('aState', new InterleavedBufferAttribute(source, 4, PERSON.phase));
    }
    geometry.instanceCount = buffer.count;
    if (source) source.needsUpdate = true;
  };
}

/** Puts a person together from tapered, rounded pieces. */
export class Figure {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly limbs: number[] = [];
  private readonly slanted: boolean;

  /** With `slanted`, light knows which way a piece tapers. */
  constructor(slanted = false) {
    this.slanted = slanted;
  }

  /** Half widths and depths at the bottom and at the top. */
  piece(x: number, z: number, y0: number, y1: number, low: readonly [number, number], high: readonly [number, number], limb: number, sides = 8): this {
    const { positions, normals, limbs } = this;
    const at = (i: number, y: number, [w, d]: readonly [number, number]): [number, number, number] => {
      const angle = ((i + 0.5) / sides) * 2 * Math.PI;
      return [x + Math.sin(angle) * w, y, z + Math.cos(angle) * d];
    };
    const face = (corners: readonly (readonly [number, number, number])[], normals3: readonly (readonly [number, number, number])[]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        positions.push(...(corners[i] ?? [0, 0, 0]));
        normals.push(...(normals3[i] ?? [0, 1, 0]));
        limbs.push(limb);
      }
    };
    const lean = this.slanted ? Math.min(4, (low[0] + low[1] - high[0] - high[1]) / 2 / (y1 - y0)) : 0.1;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [((i + 0.5) / sides) * 2 * Math.PI, ((i + 1.5) / sides) * 2 * Math.PI];
      const [na, nb] = [[Math.sin(a), lean, Math.cos(a)], [Math.sin(b), lean, Math.cos(b)]] as [[number, number, number], [number, number, number]];
      face([at(i, y0, low), at(i + 1, y0, low), at(i + 1, y1, high), at(i, y1, high)], [na, nb, nb, na]);
      face([at(i, y1, high), at(i + 1, y1, high), [x, y1, z], [x, y1, z]], []);
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('aLimb', new BufferAttribute(new Float32Array(this.limbs), 1));
    return geometry;
  }
}

/** A person of 1.74 m: long coat, head, limbs, and a lantern in the right hand for those who carry one. */
function coated(): BufferGeometry {
  const figure = new Figure();
  const piece = figure.piece.bind(figure);
  // A long coat, narrow at the shoulders, wide at the hem.
  piece(0, -0.01, 0.6, 1.1, [0.25, 0.2], [0.19, 0.145], LIMB.body);
  piece(0, 0, 1.1, 1.4, [0.19, 0.145], [0.22, 0.13], LIMB.body);
  piece(0, 0, 1.4, 1.48, [0.22, 0.13], [0.08, 0.075], LIMB.body);
  piece(0, 0.02, 1.48, 1.6, [0.06, 0.07], [0.085, 0.1], LIMB.body);
  piece(0, 0.015, 1.6, 1.66, [0.085, 0.1], [0.1, 0.115], LIMB.body);
  piece(0, 0.01, 1.66, 1.75, [0.105, 0.12], [0.07, 0.08], LIMB.body);
  for (const [side, leg, arm] of [[1, LIMB.leftLeg, LIMB.leftArm], [-1, LIMB.rightLeg, LIMB.rightArm]] as const) {
    piece(side * 0.09, 0, 0.07, 0.86, [0.055, 0.06], [0.085, 0.09], leg);
    piece(side * 0.09, 0.05, 0, 0.09, [0.06, 0.125], [0.05, 0.08], leg);
    piece(side * 0.25, 0, 0.8, 1.4, [0.042, 0.045], [0.06, 0.07], arm);
  }
  piece(-0.25, 0, 0.56, 0.72, [0.06, 0.06], [0.05, 0.05], LIMB.lantern);
  return figure.build();
}
