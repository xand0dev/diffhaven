import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { DIGITS, ink, LIGHT, type SharedUniforms } from './light.ts';

/** A box of steel. Sizes in metres, light from 0 to 1. */
export interface Cube {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** From black to silver. */
  readonly tone: number;
  readonly red?: number;
  readonly white?: number;
  /** Metres it travels when the city is built: down from the sky, or, below zero, up from the ground. */
  readonly flight?: number;
  /** The building it belongs to. */
  readonly parcel?: number;
}

const FIELDS = { aAt: 3, aSize: 3, aLook: 4, aParcel: 1 } as const;

/** One box with a face on every side. Corners from -0.5 to 0.5. */
function box(): BufferGeometry {
  const [positions, normals]: [number[], number[]] = [[], []];
  for (const axis of [0, 1, 2]) {
    for (const sign of [-1, 1]) {
      const normal = [0, 0, 0];
      normal[axis] = sign;
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const corner = (a: number, b: number) => {
        const p = [0, 0, 0];
        p[axis] = sign * 0.5;
        p[u] = a;
        p[v] = b;
        return p;
      };
      const around = [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)];
      if (sign < 0) around.reverse();
      for (const i of [0, 1, 2, 0, 2, 3]) {
        positions.push(...(around[i] ?? []));
        normals.push(...normal);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  return geometry;
}

/** A pile of boxes in one draw call. */
export function cubeGeometry(cubes: readonly Cube[]): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const shape = box();
  for (const name of ['position', 'normal']) geometry.setAttribute(name, shape.getAttribute(name));
  const data = { aAt: [] as number[], aSize: [] as number[], aLook: [] as number[], aParcel: [] as number[] };
  for (const { x, y, z, width, height, depth, tone, red = 0, white = 0, flight = 0, parcel = -1 } of cubes) {
    data.aAt.push(x, y, z);
    data.aSize.push(width, height, depth);
    data.aLook.push(tone, red, white, flight);
    data.aParcel.push(parcel);
  }
  for (const name of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data[name]), FIELDS[name]).setUsage(DynamicDrawUsage));
  }
  geometry.instanceCount = cubes.length;
  return geometry;
}

export const CUBE_VARYINGS = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vNormalW;
  varying vec3 vFace;
  varying vec3 vWorld;
  varying vec4 vLook;
  varying float vChance;
  /** Metres from the axis of the door, from the front and above the street; how much of the seam is lit and open. */
  varying vec4 vDoor;
  varying float vOpen;
  /** How far the building steps back for others. */
  varying float vQuiet;
`;

const VERTEX = /* glsl */ `
  attribute vec3 aAt;
  attribute vec3 aSize;
  attribute vec4 aLook;
  attribute float aParcel;
  uniform highp sampler2D uParcels;
  ${CUBE_VARYINGS}

  /** Cubes fly in from above and set down one row after another, or rise from the ground. */
  void fly(inout vec3 at, inout vec3 size) {
    #if defined(FRONT_ARRIVING) || defined(FRONT_LEAVING)
      vec3 home = (modelMatrix * vec4(aAt, 1.0)).xyz;
      float away = length(home.xz - uFront.xy);
      float chance = frontHash(home * 1.7);
      float width = 5.0 + away * 0.55;
      float wait = clamp(home.y / 26.0, 0.0, 1.0) * 0.8 + chance * 0.35;
      float done = clamp((uFront.z - away) / width - wait, 0.0, 1.0);
      #ifdef FRONT_LEAVING
        done = 1.0 - clamp((uFront.z - away) / width * 1.6 - (0.7 - wait * 0.6), 0.0, 1.0);
      #endif
      float ease = 1.0 - pow(1.0 - done, 3.0);
      at.y += aLook.w * (1.0 - ease) * (0.6 + chance);
      size *= smoothstep(0.0, 0.35, done) * (1.0 + 0.1 * sin(done * 3.14159));
    #endif
  }

  void main() {
    vec3 at = aAt;
    vec3 size = aSize;
    vDoor = vec4(99.0, 99.0, aAt.y, 0.0);
    vOpen = 0.0;
    vQuiet = 0.0;
    if (aParcel > -0.5) {
      vec4 place = texelFetch(uParcels, ivec2(int(aParcel), 0), 0);
      vec4 state = texelFetch(uParcels, ivec2(int(aParcel), 1), 0);
      vec2 off = vec2(aAt.x - place.x, place.z - (aAt.z - place.y) * place.w);
      vOpen = state.y;
      vQuiet = state.w;
      // The cubes around the door draw back when it opens.
      float nook = step(abs(off.x), aSize.x * 0.55) * step(off.y, aSize.z * 0.8) * step(aAt.y - aSize.y * 0.5, 4.2);
      float drawn = nook * state.y * min(aSize.z * 0.85, 1.5);
      at.z -= place.w * drawn;
      vDoor = vec4(off.x + position.x * aSize.x, off.y + drawn - position.z * aSize.z * place.w, 0.0, state.x * state.z);
    }
    fly(at, size);
    vLocal = position * aSize;
    vSize = aSize;
    vFace = normal;
    vLook = aLook;
    vChance = fract(sin(dot(aAt, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vWorld = (modelMatrix * vec4(at + position * size, 1.0)).xyz;
    vDoor.z = vWorld.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

/** Brushed steel with a bevel. The light on the bevel draws every edge. */
export const STEEL = /* glsl */ `
  struct Steel { vec3 color; vec3 normal; float gap; };
  Steel steelOf(vec3 local, vec3 size, vec3 face, vec3 normalW, float tone, float chance, float pixel) {
    vec3 side = abs(face);
    vec2 at = side.x > 0.5 ? local.zy : side.y > 0.5 ? local.xz : local.xy;
    vec2 half2 = (side.x > 0.5 ? size.zy : side.y > 0.5 ? size.xz : size.xy) * 0.5;
    float bevel = clamp(min(half2.x, half2.y) * 0.075, 0.008, 0.09);
    vec2 edge = half2 - abs(at);
    float near = min(edge.x, edge.y);
    float seen = smoothstep(bevel * 2.4, bevel * 0.5, pixel);
    float slope = smoothstep(bevel + pixel, bevel * 0.35, near) * seen;
    vec2 lean = edge.x < edge.y ? vec2(sign(at.x), 0.0) : vec2(0.0, sign(at.y));
    vec3 tilt = side.x > 0.5 ? vec3(0.0, lean.y, lean.x) : side.y > 0.5 ? vec3(lean.x, 0.0, lean.y) : vec3(lean, 0.0);
    float gap = smoothstep(bevel * 0.34 + pixel * 0.6, bevel * 0.1, near) * seen;
    // Long scratches in one direction, a different one on every cube.
    vec2 grain = chance > 0.5 ? at : at.yx;
    float brushed = hash1(vec2(floor(grain.y * 46.0) + chance * 91.0, floor(grain.x * 1.3 + chance * 7.0)));
    brushed = mix(0.5, brushed, smoothstep(0.03, 0.006, pixel));
    vec3 color = mix(mix(${ink('pit')}, ${ink('iron')}, smoothstep(0.0, 0.34, tone)), ${ink('silver')}, smoothstep(0.3, 1.0, tone));
    color *= 0.82 + 0.36 * brushed;
    return Steel(color, normalize(normalW + tilt * slope * 0.75), gap);
  }
`;

const FRAGMENT = /* glsl */ `
  ${LIGHT}
  ${DIGITS}
  ${STEEL}
  ${CUBE_VARYINGS}
  void main() {
    float pixel = length(fwidth(vLocal)) * 0.6;
    Steel steel = steelOf(vLocal, vSize, vFace, vNormalW, vLook.x, vChance, pixel);
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 light = lightOn(steel.normal) + lampLight(vWorld, vNormalW) + boatLight(vWorld, steel.normal);
    vec3 color = steel.color * light;
    // The polish on the bevel catches the key light.
    vec3 half1 = normalize(uKey - view);
    color += uKeyLight * pow(max(dot(steel.normal, half1), 0.0), 38.0) * 0.16;
    color += emptiness(reflect(view, steel.normal)) * (0.12 + 0.6 * pow(1.0 - abs(dot(view, steel.normal)), 4.0));
    color *= 1.0 - 0.88 * steel.gap;
    // Streets are deeper than roofs. From above the whole plan has to be read, so the dark gives way.
    if (vDoor.x < 90.0) color *= 0.55 + 0.45 * smoothstep(0.5, 9.0, vWorld.y);
    color *= 1.0 + 1.1 * smoothstep(40.0, 150.0, cameraPosition.y) + 1.4 * smoothstep(150.0, 420.0, cameraPosition.y);

    // A digit is cut into some of the cubes, and now and then it changes its mind.
    float face1 = min(vSize.x, vSize.y);
    if (vChance > 0.88 && vOpen * step(abs(vDoor.x), 2.0) < 0.1 && vFace.y == 0.0 && vSize.y > 0.7 && vLook.y + vLook.z < 0.01) {
      vec2 at = (vFace.x != 0.0 ? vec2(vLocal.z * -vFace.x, vLocal.y) : vec2(vLocal.x * vFace.z, vLocal.y)) / (face1 * vec2(0.36, 0.5)) + 0.5;
      float turn = floor(uTime * 0.35 + vChance * 91.0);
      float cut = digit(at, hash1(vec2(turn, vChance * 313.0)) > 0.5);
      color += ${ink('silver')} * cut * 0.5 * smoothstep(face1 * 0.12, face1 * 0.02, pixel);
    }

    // Somebody left the light on: a few cubes of a building are lamps behind frosted glass.
    if (vDoor.x < 90.0 && vChance > 0.7 && vChance < 0.8 && vFace.y == 0.0 && vLook.y < 0.01 && vWorld.y > 5.0) {
      vec2 at = (vFace.x != 0.0 ? vLocal.zy / vSize.zy : vLocal.xy / vSize.xy);
      float pane = smoothstep(0.36, 0.33 - pixel * 0.3, abs(at.x)) * smoothstep(0.36, 0.33 - pixel * 0.3, abs(at.y));
      float blind = 0.55 + 0.45 * step(0.35, fract(at.y * 7.0));
      color += ${ink('lamp')} * pane * mix(blind, 0.8, smoothstep(0.02, 0.08, pixel)) * (0.14 + 0.5 * fract(vChance * 137.0)) * (1.0 - vQuiet);
    }

    vec3 glow = ${ink('red')} * vLook.y * 2.2 * (1.0 - 0.75 * steel.gap) + ${ink('lamp')} * vLook.z * 1.5 * (0.72 + 0.28 * smoothstep(0.5, 0.2, max(abs(vLocal.x / vSize.x), abs(vLocal.z / vSize.z))));

    // The seam: one red line up the wall. Open, it is a red room with the source already set in lines.
    if (vDoor.w > 0.001 && vDoor.y < 2.4 && vFace.y == 0.0) {
      float x = abs(vDoor.x);
      float height = vDoor.z - 1.4;
      float wide = 0.045 + fwidth(vDoor.x);
      float front = smoothstep(1.7, 0.2, vDoor.y);
      float line = smoothstep(wide + 0.03, wide, x) * step(height, vDoor.w) * step(0.0, height) * front;
      float hall = vOpen * smoothstep(0.02, 0.1, vDoor.y) * step(x, 1.6) * step(height, 4.4);
      float row = floor(height / 0.19);
      float indent = 0.1 * floor(hash1(vec2(row, 3.0)) * 4.0);
      float along = vFace.x != 0.0 ? vDoor.y - 0.15 : vDoor.x + 0.55;
      float inked = step(indent, along) * step(along, indent + 0.25 + 0.75 * hash1(vec2(row, 9.0))) * step(0.2, hash1(vec2(row, 5.0)));
      inked *= smoothstep(0.5, 0.36, abs(fract(height / 0.19) - 0.5) * 1.7) * step(height, 3.6) * step(0.4, height);
      glow = mix(glow, ${ink('red')} * 2.4, line * (1.0 - 0.6 * vOpen));
      glow += ${ink('red')} * exp(-x * 2.6) * front * 0.12 * step(height, vDoor.w);
      // Deep in the wall the light is strongest, and the lines stand before it.
      float deep = hall * mix(0.16, 0.42, smoothstep(3.8, 0.0, height)) * mix(0.45, 1.0, smoothstep(0.0, 0.9, vDoor.y));
      color *= 1.0 - 0.8 * hall;
      glow = mix(glow, ${ink('deepRed')} * deep, hall);
      glow += ${ink('paper')} * inked * hall * 0.9;
      glow += ${ink('red')} * vOpen * exp(-x * 1.5) * front * (1.0 - hall) * smoothstep(5.5, 3.0, height) * 0.22;
    }
    color *= 1.0 - 0.78 * vQuiet;
    glow *= 1.0 - 0.85 * vQuiet;
    gl_FragColor = vec4(max(sunk(color + glow, vWorld) + glow * 0.12, 0.0), 1.0);
  }
`;

/** The material of every cube that stands on land or on the boat. */
export const steelMaterial = (shared: SharedUniforms, more: Record<string, IUniform> = {}): ShaderMaterial =>
  new ShaderMaterial({ uniforms: { ...shared, ...more }, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { FLIES: '' } });

export function pile(cubes: readonly Cube[], material: ShaderMaterial): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const mesh = new Mesh(cubeGeometry(cubes), material);
  mesh.frustumCulled = false;
  return mesh;
}
