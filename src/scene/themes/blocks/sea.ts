import { BufferAttribute, BufferGeometry, Group, InstancedBufferGeometry, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4, type IUniform, type Texture } from 'three';
import type { Rect } from '../../../domain/types.ts';
import { seaShader } from '../../../simulation/sea.ts';
import { hullShader } from '../harbour/hull.ts';
import type { Layer } from '../harbour/layer.ts';
import type { Mirror } from '../harbour/mirror.ts';
import { DIGITS, ink, LIGHT, type SharedUniforms } from './light.ts';

/** Fields of columns around the eye: side of a column in metres, and columns along one side of the field. */
const FIELDS = [{ cell: 0.8, side: 176 }, { cell: 3.2, side: 176 }] as const;
const WEAK = [{ cell: 1.6, side: 72 }, { cell: 6.4, side: 88 }] as const;
const FAR = 4400;

export interface SeaInputs {
  readonly mirror: Mirror | null;
  readonly wake: Texture | null;
  readonly wakeRect: Vector4;
}

export interface BlockSea extends Layer {
  refine(weak: boolean): void;
  prepare(eye: Vector3, inputs: SeaInputs): void;
}

/** The sea as a field of black columns. Each one rides the same waves as the boat, so the water moves like keys of a piano. */
export function createSea(shelter: Rect, shared: SharedUniforms): BlockSea {
  const root = new Group();
  const uniforms = {
    ...shared,
    uShelter: { value: new Vector4(shelter.minX, shelter.minZ, shelter.maxX, shelter.maxZ) },
    uCentre: { value: new Vector3() },
    uMirror: { value: null as Texture | null },
    uMirrorMatrix: { value: new Matrix4() },
    uMirrored: { value: 0 },
    uWake: { value: null as Texture | null },
    uWakeRect: { value: new Vector4(0, 0, 1, 0) },
  } satisfies Record<string, IUniform>;
  const column = columnShape();
  const make = (cell: number, side: number, hole: number) => {
    const geometry = new InstancedBufferGeometry();
    for (const name of ['position', 'normal']) geometry.setAttribute(name, column.getAttribute(name));
    geometry.instanceCount = side * side;
    const own = { uCell: { value: cell }, uSide: { value: side }, uHole: { value: hole } };
    const material = new ShaderMaterial({ uniforms: { ...uniforms, ...own }, vertexShader: COLUMNS, fragmentShader: FRAGMENT });
    return new Mesh(geometry, material);
  };
  const plain = new Mesh(plane(), new ShaderMaterial({
    uniforms: { ...uniforms, uCell: { value: 12.8 } }, vertexShader: PLAIN, fragmentShader: FRAGMENT, defines: { PLAIN: '' },
  }));
  const sets = [FIELDS, WEAK].map((fields) =>
    fields.map(({ cell, side }, i) => {
      const inner = fields[i - 1];
      return make(cell, side, inner ? (inner.cell * inner.side) / 2 : 0);
    }),
  );
  const meshes = [plain, ...sets.flat()];
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    // After everything solid: columns under the islands then cost nothing.
    mesh.renderOrder = 0.5;
    root.add(mesh);
  }
  const refine = (weak: boolean) => {
    sets[0]?.forEach((mesh) => (mesh.visible = !weak));
    sets[1]?.forEach((mesh) => (mesh.visible = weak));
  };
  refine(false);
  return {
    object: root,
    refine,
    prepare(eye, { mirror, wake, wakeRect }) {
      // Both fields move in steps of the larger cell, so no column ever slides.
      uniforms.uCentre.value.set(Math.round(eye.x / 6.4) * 6.4, eye.y, Math.round(eye.z / 6.4) * 6.4);
      uniforms.uMirror.value = mirror?.texture ?? null;
      uniforms.uMirrored.value = mirror ? 1 : 0;
      if (mirror) uniforms.uMirrorMatrix.value.copy(mirror.matrix);
      uniforms.uWake.value = wake;
      uniforms.uWakeRect.value.copy(wakeRect);
    },
    dispose() {
      root.removeFromParent();
      for (const { geometry, material } of meshes) {
        geometry.dispose();
        material.dispose();
      }
      column.dispose();
    },
  };
}

/** A top and four sides, from 0 at the top down to -1. */
function columnShape(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const face = (corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...(corners[i] ?? [0, 0, 0]));
      normals.push(...normal);
    }
  };
  const h = 0.5;
  face([[-h, 0, h], [h, 0, h], [h, 0, -h], [-h, 0, -h]], [0, 1, 0]);
  face([[-h, -1, h], [h, -1, h], [h, 0, h], [-h, 0, h]], [0, 0, 1]);
  face([[h, -1, -h], [-h, -1, -h], [-h, 0, -h], [h, 0, -h]], [0, 0, -1]);
  face([[h, -1, h], [h, -1, -h], [h, 0, -h], [h, 0, h]], [1, 0, 0]);
  face([[-h, -1, -h], [-h, -1, h], [-h, 0, h], [-h, 0, -h]], [-1, 0, 0]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  return geometry;
}

/** The sea beyond the columns: a flat ring that only draws their joints. */
function plane(): BufferGeometry {
  const inner = ((FIELDS[1].cell * FIELDS[1].side) / 2) * 0.99;
  const positions: number[] = [];
  const rings = [inner, FAR];
  for (let i = 0; i < 4; i++) {
    const at = (ring: number, k: number) => {
      const r = rings[ring] ?? 0;
      return [[-r, 0, -r], [r, 0, -r], [r, 0, r], [-r, 0, r]][k % 4] ?? [0, 0, 0];
    };
    for (const [ring, k] of [[0, i], [1, i + 1], [1, i], [0, i], [0, i + 1], [1, i + 1]] as const) positions.push(...at(ring, k));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

const VARYINGS = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec3 vSlope;
  /** Foam, chance, height of the column. */
  varying vec3 vState;
`;

const COLUMNS = /* glsl */ `
  ${seaShader}
  uniform float uTime;
  uniform vec3 uCentre;
  uniform float uCell;
  uniform int uSide;
  uniform float uHole;
  uniform sampler2D uWake;
  uniform vec4 uWakeRect;
  ${VARYINGS}
  void main() {
    ivec2 cell = ivec2(gl_InstanceID % uSide, gl_InstanceID / uSide) - uSide / 2;
    vec2 off = (vec2(cell) + 0.5) * uCell;
    vec2 place = uCentre.xz + off;
    if (max(abs(off.x), abs(off.y)) < uHole) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 number = floor(place / uCell);
    float chance = fract(sin(dot(number, vec2(127.1, 311.7))) * 43758.5453);
    vec3 sea = swell(place, uTime, uCell);
    vec4 wake = vec4(0.0);
    if (uWakeRect.w > 0.5) {
      vec2 uv = (place - uWakeRect.xy) / uWakeRect.z + 0.5;
      if (uv.x > 0.01 && uv.y > 0.01 && uv.x < 0.99 && uv.y < 0.99) wake = textureLod(uWake, uv, 1.5);
    }
    // Small waves of the wind, one value for a column.
    float breeze = sin(dot(place, vec2(0.9, 1.7)) - uTime * 2.1) * sin(dot(place, vec2(-1.3, 0.6)) - uTime * 1.6 + chance * 1.5);
    float height = sea.x + wake.x * 1.25 + (breeze * 0.055 + (chance - 0.5) * 0.05) * uWind * smoothstep(5.0, 0.8, uCell) - 0.02;
    vec3 p = vec3(place.x, height, place.y) + position * vec3(uCell * 0.972, 1.5, uCell * 0.972);
    vWorld = p;
    vNormalW = normal;
    vLocal = vec3(position.x, position.y * 1.5 / uCell, position.z);
    vSlope = vec3(sea.y + wake.y, sea.z + wake.z, breeze);
    vState = vec3(wake.w, chance, height);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const PLAIN = /* glsl */ `
  uniform vec3 uCentre;
  ${VARYINGS}
  void main() {
    vWorld = vec3(uCentre.x, -0.45, uCentre.z) + position;
    vNormalW = vec3(0.0, 1.0, 0.0);
    vLocal = vec3(0.0);
    vSlope = vec3(0.0);
    vState = vec3(0.0, 0.5, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${LIGHT}
  ${DIGITS}
  ${hullShader}
  uniform float uCell;
  uniform sampler2D uMirror;
  uniform mat4 uMirrorMatrix;
  uniform float uMirrored;
  uniform mat4 uAboard;
  ${VARYINGS}
  void main() {
    vec3 aboard = (uAboard * vec4(vWorld, 1.0)).xyz;
    if (uBoat.w > 0.5 && abs(aboard.x) < hullHalf(aboard.z, aboard.y + 0.05) - 0.05) discard;

    vec3 ray = vWorld - cameraPosition;
    float distance = length(ray);
    vec3 view = ray / distance;
    vec3 local = vLocal;
    #ifdef PLAIN
      vec2 cell = fract(vWorld.xz / uCell) - 0.5;
      local = vec3(cell.x, 0.0, cell.y);
      float pixel = length(fwidth(vWorld.xz)) / uCell * 0.6;
    #else
      float pixel = length(fwidth(vLocal)) * 0.6;
    #endif
    bool top = vNormalW.y > 0.5;
    vec2 edge = 0.5 - abs(top ? local.xz : vec2(abs(vNormalW.x) > 0.5 ? local.z : local.x, 0.0));
    float near = top ? min(edge.x, edge.y) : min(edge.x, -local.y);
    float seen = smoothstep(0.16, 0.03, pixel);
    float bevel = smoothstep(0.05 + pixel, 0.015, near) * seen;
    float gap = smoothstep(0.014 + pixel * 0.5, 0.004, near) * seen;

    // The top leans with its wave, which breaks the mirror into tiles.
    vec3 normal = vNormalW;
    if (top) {
      vec2 lean = -vSlope.xy * 0.8 + (vec2(vState.y, fract(vState.y * 57.0)) - 0.5) * 0.05;
      vec2 out1 = edge.x < edge.y ? vec2(sign(local.x), 0.0) : vec2(0.0, sign(local.z));
      normal = normalize(vec3(lean.x + out1.x * bevel * 0.7, 1.0, lean.y + out1.y * bevel * 0.7));
    }
    vec3 light = lightOn(normal) + boatLight(vWorld, normal);
    float foam = smoothstep(0.1 + vState.y * 0.42, 0.42 + vState.y * 0.5, vState.x);
    vec3 steel = mix(${ink('pit')} * 1.15, ${ink('iron')}, clamp(vState.z * 0.9 + 0.12 + vState.y * 0.16, 0.0, 1.0));
    steel = mix(steel, ${ink('silver')} * 0.95, foam);
    vec3 color = steel * light;

    vec3 bounce = reflect(view, normal);
    bounce.y = abs(bounce.y) + 0.01;
    vec3 shine = emptiness(bounce);
    if (uMirrored > 0.5 && top) {
      vec4 clip = uMirrorMatrix * vec4(vWorld + vec3(normal.x, 0.0, normal.z) * min(distance * 0.35, 16.0), 1.0);
      vec2 uv = clip.xy / max(clip.w, 0.01) * 0.5 + 0.5;
      vec2 inside = smoothstep(vec2(0.5), vec2(0.46), abs(uv - 0.5));
      shine = mix(shine, min(textureLod(uMirror, uv, 0.6).rgb, vec3(5.0)), inside.x * inside.y);
    }
    float facing = max(dot(-view, normal), 0.0);
    color += shine * (0.09 + 0.8 * pow(1.0 - facing, 3.6)) * (1.0 - foam * 0.8);
    color += uKeyLight * pow(max(dot(normal, normalize(uKey - view)), 0.0), 90.0) * 0.55 * (1.0 - foam);
    color *= 1.0 - 0.8 * gap;
    if (!top) color *= mix(0.75, 0.2, clamp(-local.y * uCell / 0.7, 0.0, 1.0));

    // Digits swim up in some of the columns; those in the wake burn.
    if (top && vState.y > 0.955 && uCell < 2.0) {
      float turn = floor(uTime * 0.6 + vState.y * 700.0);
      float cut = digit(vec2(local.x, -local.z) / vec2(0.42, 0.62) + 0.5, hash1(vec2(turn, vState.y * 91.0)) > 0.5);
      color += mix(${ink('silver')} * 0.16, ${ink('red')} * 1.6, smoothstep(0.03, 0.2, vState.x)) * cut * seen;
    }
    gl_FragColor = vec4(max(sunk(color, vWorld), 0.0), 1.0);
  }
`;
