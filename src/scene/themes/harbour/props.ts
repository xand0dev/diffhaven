import { DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, type BufferGeometry } from 'three';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn?: number;
  readonly scale?: number;
  /** Colour variation, 0 to 1. */
  readonly tint?: number;
  /** Height of the bob on the water, in metres. */
  readonly float?: number;
}

/** Small things move with the wind and the water; what they are made of comes from `STUFF`. */
const VERTEX = /* glsl */ `
  uniform float uTime;
  attribute float aPart;
  attribute vec2 aVary;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  varying float vTint;
  void main() {
    vec3 local = position;
    float beat = uTime * 0.7 + instanceMatrix[3].x;
    // What floats rolls a little; leaves tremble.
    float roll = aVary.y * 0.55 * sin(beat * 0.83 + 1.0);
    local.xy += vec2(-roll * local.y, roll * local.x);
    if (aPart > 3.5 && aPart < 4.5) local += 0.018 * sin(uTime * vec3(1.7, 2.3, 1.9) + position * 5.0 + instanceMatrix[3].x);
    vec4 world = instanceMatrix * vec4(local, 1.0);
    world.y += aVary.y * sin(beat);
    vLocal = position;
    vWorld = world.xyz;
    vNormalW = normalize(mat3(instanceMatrix) * normal);
    vPart = aPart;
    vTint = aVary.x;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying float vPart;
  varying float vTint;
  void main() {
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 normal = normalize(vNormalW);
    int part = int(vPart + 0.5);
    float pixel = length(fwidth(vLocal)) * 0.7;
    float near = smoothstep(0.08, 0.01, pixel);
    float mottle = noise2(vLocal.xz * 3.0 + vLocal.y * 2.0 + vTint * 20.0);
    float gloss = 0.03;
    float height = 0.0;
    vec3 color = ${ink('concrete')} * 0.6;
    vec3 glow = vec3(0.0);
    if (part == 0) {
      color = ${ink('paper')} * 0.7 * mix(1.0, 0.72, smoothstep(0.55, 0.8, mottle));
      gloss = 0.1;
    } else if (part == 1) {
      float rough = noise2(vLocal.xz * 2.3 + vLocal.y * 1.9) * 0.6 + noise2(vLocal.zy * 7.0 + vLocal.x) * 0.4;
      height = rough * 0.05 * near;
      color = mix(${ink('concreteDark')}, ${ink('concrete')}, 0.2) * (0.5 + 0.7 * rough);
      color = mix(vec3(0.014, 0.028, 0.02), color, smoothstep(-0.1, 0.7, vWorld.y + rough * 0.5));
    } else if (part == 2) {
      color = mix(vec3(0.055, 0.075, 0.075), vec3(0.1, 0.06, 0.042), smoothstep(0.5, 0.75, mottle + 0.12 * vTint));
      gloss = 0.16;
    } else if (part == 3) {
      float grain = noise2(vec2((vLocal.x + vLocal.z) * 3.0, vLocal.y * 34.0));
      float board = smoothstep(0.02 + pixel, 0.0, (0.5 - abs(fract(vLocal.y / 0.17) - 0.5)) * 0.17) * near;
      color = mix(vec3(0.17, 0.095, 0.05), vec3(0.3, 0.19, 0.11), vTint) * (0.7 + 0.5 * grain) * (1.0 - 0.6 * board);
      gloss = 0.05;
    } else if (part == 4) {
      vec3 leaf = mix(vec3(0.035, 0.085, 0.05), vec3(0.12, 0.13, 0.045), vTint);
      color = leaf * (0.55 + 0.9 * hash1(floor(vLocal.xz * 7.0) + floor(vLocal.y * 7.0)));
    } else if (part == 5) {
      glow = ${ink('lamp')} * 1.6 * uLamps;
    } else if (part == 6) {
      glow = ${ink('amber')} * vec3(1.0, 0.92, 0.8) * (0.42 + 0.3 * mottle) * uLamps;
    } else if (part == 7) {
      color = ${ink('smokeGlass')} * 0.8;
    } else if (part == 8) {
      color = vec3(0.46, 0.42, 0.34) * (0.75 + 0.25 * sin((vLocal.y + vLocal.x * 0.4) * 70.0) * near);
    } else if (part == 9) {
      vec3 paint = vTint < 0.4 ? vec3(0.32, 0.062, 0.042) : vTint < 0.7 ? vec3(0.045, 0.14, 0.16) : vec3(0.1, 0.13, 0.17);
      color = paint * (0.82 + 0.36 * mottle);
      gloss = 0.12;
    } else if (part == 10) {
      vec2 brick = masonry(vec2(vLocal.x + vLocal.z, vLocal.y), vec2(0.27, 0.09), 0.012, pixel);
      height = -0.008 * brick.x;
      color = mix(vec3(0.24, 0.1, 0.068) * (0.75 + 0.5 * brick.y), vec3(0.2, 0.19, 0.175), brick.x);
    }
    normal = embossed(normal, vWorld, height);
    vec3 light = domeLight(normal) + streetLight(vWorld) + boatLight(vWorld, normal);
    // Leaves let some light through from behind.
    if (part == 4) light += (uLight * 0.35 + ${ink('lamp')} * 0.03 * uLamps) * (0.4 + 0.6 * max(vNormalW.y, 0.0)) + vec3(0.0);
    color *= light;
    color += skyColor(reflect(view, normal)) * gloss * (0.4 + 3.0 * pow(1.0 - abs(dot(view, normal)), 3.0)) * step(glow.r, 0.001);
    gl_FragColor = graded(throughAir(color + glow, vWorld) + glow * 0.12);
  }
`;

export interface Props extends Layer {
  /** Where every copy stands, also those that are not drawn. */
  readonly matrices: Float32Array;
  /** Keeps only the copies that can be made out from here. Does nothing while the eye stays about where it was. */
  near(eye: { readonly x: number; readonly y: number; readonly z: number }): void;
  /** Leaves the whole kind out. */
  omit(omitted: boolean): void;
}

/** Metres the eye may move before the copies are sorted out again. */
const STRIDE = 12;

/** Many copies of one small object in a single draw call. Those farther away than `reach` metres are not drawn. */
export function createProps(geometry: BufferGeometry, places: readonly Placement[], shared: SharedUniforms, reach = Infinity): Props {
  const material = new ShaderMaterial({ side: DoubleSide, uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const props = createCopies(geometry, material, places, reach);
  return { ...props, ...layer(props.object, geometry, material) };
}

/** The same for any material. It learns the tint and the float of a copy from `aVary` and is not owned by the copies. */
export function createCopies(geometry: BufferGeometry, material: ShaderMaterial, places: readonly Placement[], reach = Infinity): Props {
  const mesh = new InstancedMesh(geometry, material, places.length);
  const varied = new Float32Array(places.length * 2);
  const matrix = new Matrix4();
  const scaling = new Matrix4();
  places.forEach((place, i) => {
    const scale = place.scale ?? 1;
    matrix.makeRotationY(place.turn ?? 0).multiply(scaling.makeScale(scale, scale, scale)).setPosition(place.x, place.y, place.z);
    mesh.setMatrixAt(i, matrix);
    varied.set([place.tint ?? 0.5, place.float ?? 0], i * 2);
  });
  const vary = new InstancedBufferAttribute(varied, 2);
  geometry.setAttribute('aVary', vary);
  mesh.frustumCulled = false;
  // Every copy as it was placed; the buffers of the mesh hold a selection of them.
  const all = { matrices: Float32Array.from(mesh.instanceMatrix.array), varied: varied.slice() };
  // Layers take turns, so that they never all sort in one frame.
  const stride = STRIDE + (places.length % 7);
  let omitted = false;
  let last: { x: number; y: number; z: number } | null = null;
  return {
    ...layer(mesh, geometry),
    matrices: all.matrices,
    omit(value) {
      omitted = value;
      mesh.visible = !value;
      last = null;
    },
    near(eye) {
      if (reach === Infinity || omitted || (last && Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z) < stride)) return;
      last = { x: eye.x, y: eye.y, z: eye.z };
      let count = 0;
      const far = (reach + stride) ** 2;
      places.forEach(({ x, y, z }, i) => {
        if ((x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2 > far) return;
        for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[count * 16 + k] = all.matrices[i * 16 + k] ?? 0;
        varied[count * 2] = all.varied[i * 2] ?? 0;
        varied[count * 2 + 1] = all.varied[i * 2 + 1] ?? 0;
        count++;
      });
      mesh.count = count;
      mesh.visible = count > 0 && !omitted;
      mesh.instanceMatrix.needsUpdate = true;
      vary.needsUpdate = true;
    },
  };
}
