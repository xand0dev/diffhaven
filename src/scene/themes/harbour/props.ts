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

/** Surfaces of small things. Indexes follow `PART`; the two spare ones become leaves and paper-white paint. */
const VERTEX = /* glsl */ `
  uniform float uTime;
  attribute float aPart;
  attribute vec2 aVary;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vPart;
  varying float vTint;
  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    world.y += aVary.y * sin(uTime * 0.7 + instanceMatrix[3].x);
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
  varying float vPart;
  varying float vTint;
  void main() {
    vec3 light = domeLight(normalize(vNormalW)) + boatLight(vWorld, normalize(vNormalW));
    int part = int(vPart + 0.5);
    vec3 color = ${ink('concrete')} * 0.6;
    vec3 glow = vec3(0.0);
    if (part == 2) color = mix(${ink('verdigris')}, ${ink('rust')}, step(0.55, vTint)) * 0.5;
    if (part == 0) color = ${ink('paper')} * 0.72;
    if (part == 4) color = ${ink('foliage')} * mix(0.7, 1.2, vTint);
    if (part == 7) color = ${ink('smokeGlass')};
    if (part == 5) glow = ${ink('lamp')} * 1.6 * uLamps;
    if (part == 6) glow = ${ink('amber')} * 0.55 * uLamps;
    color *= light;
    gl_FragColor = graded(throughAir(color + glow, vWorld) + glow * 0.12);
  }
`;

/** Many copies of one small object in a single draw call. */
export function createProps(geometry: BufferGeometry, places: readonly Placement[], shared: SharedUniforms): Layer {
  const material = new ShaderMaterial({ side: DoubleSide, uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const mesh = new InstancedMesh(geometry, material, places.length);
  const vary = new Float32Array(places.length * 2);
  const matrix = new Matrix4();
  const scaling = new Matrix4();
  places.forEach((place, i) => {
    const scale = place.scale ?? 1;
    matrix.makeRotationY(place.turn ?? 0).multiply(scaling.makeScale(scale, scale, scale)).setPosition(place.x, place.y, place.z);
    mesh.setMatrixAt(i, matrix);
    vary.set([place.tint ?? 0.5, place.float ?? 0], i * 2);
  });
  geometry.setAttribute('aVary', new InstancedBufferAttribute(vary, 2));
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material);
}
