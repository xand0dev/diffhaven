import {
  DepthTexture, DoubleSide, InstancedBufferAttribute, InstancedMesh, LessEqualCompare, LinearFilter, Matrix4, Mesh, OrthographicCamera, RedFormat, Scene,
  ShaderMaterial, Sphere, Vector3, WebGLRenderTarget, type BufferGeometry, type IUniform, type Object3D, type WebGLRenderer,
} from 'three';
import type { Rect } from '../../../domain/types.ts';

/** Metres around the visitor that get a picture of their own, and the way after which it is taken again. */
const CLOSE = 27;
const STRIDE = 5;
/** From here on nobody sees the difference. */
const HIGH = 75;
const HULL = 5.4;
/** Half a metre of shadow at the end of a street: a smaller move of the sun is not worth a new picture. */
const TURNED = Math.cos(0.0009);
/** A sun that is this far from where it was has not moved, it was put there. */
const LEAP = Math.cos(0.1);

type Within = (x: number, y: number, z: number, size: number) => boolean;

/** Distances as the sun sees them. */
class SunPicture {
  readonly depth: DepthTexture;
  /** From the world into the picture, 0 to 1 on every axis. */
  readonly at = new Matrix4();
  grain = 0;
  private readonly size: number;
  private readonly camera = new OrthographicCamera();
  private readonly target: WebGLRenderTarget;

  constructor(size: number) {
    this.size = size;
    this.depth = new DepthTexture(size, size);
    this.depth.compareFunction = LessEqualCompare;
    this.depth.minFilter = this.depth.magFilter = LinearFilter;
    this.target = new WebGLRenderTarget(size, size, { format: RedFormat, depthTexture: this.depth });
  }

  /** Looks along the light at a box, given by its corners. */
  frame(key: Vector3, corners: readonly Vector3[]): void {
    const { camera } = this;
    camera.position.set(0, 0, 0);
    camera.up.set(0, 1, 0);
    camera.lookAt(-key.x, -key.y, -key.z);
    camera.updateMatrixWorld();
    const seen = corners.map((corner) => corner.clone().applyMatrix4(camera.matrixWorldInverse));
    const [xs, ys, zs] = [seen.map(({ x }) => x), seen.map(({ y }) => y), seen.map(({ z }) => z)];
    camera.left = Math.min(...xs);
    camera.right = Math.max(...xs);
    camera.bottom = Math.min(...ys);
    camera.top = Math.max(...ys);
    camera.near = -Math.max(...zs) - 2;
    camera.far = -Math.min(...zs) + 2;
    this.settle();
  }

  /** Looks at a square around a point and at everything that stands between it and the sun. */
  centre(key: Vector3, middle: Vector3, half: number, before: number, behind: number): void {
    const { camera, size } = this;
    camera.position.set(0, 0, 0);
    camera.up.set(0, 1, 0);
    camera.lookAt(-key.x, -key.y, -key.z);
    camera.updateMatrixWorld();
    const seen = middle.clone().applyMatrix4(camera.matrixWorldInverse);
    // In whole steps, so that edges do not crawl when the picture is taken again.
    const step = (2 * half) / size;
    const [x, y] = [Math.round(seen.x / step) * step, Math.round(seen.y / step) * step];
    [camera.left, camera.right, camera.bottom, camera.top] = [x - half, x + half, y - half, y + half];
    [camera.near, camera.far] = [-seen.z - before, -seen.z + behind];
    this.settle();
  }

  /** Tells whether a thing of some size at a place can be in the picture, or can throw its shadow into it. */
  within(): Within {
    const { left, right, bottom, top, matrixWorldInverse } = this.camera;
    const [a = 0, b = 0, , , c = 0, d = 0, , , e = 0, f = 0, , , g = 0, h = 0] = matrixWorldInverse.elements;
    return (x, y, z, size) => {
      const across = a * x + c * y + e * z + g;
      const up = b * x + d * y + f * z + h;
      return across > left - size && across < right + size && up > bottom - size && up < top + size;
    };
  }

  draw(renderer: WebGLRenderer, scene: Scene): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
  }

  dispose(): void {
    this.target.dispose();
    this.depth.dispose();
  }

  private settle(): void {
    const { camera } = this;
    camera.updateProjectionMatrix();
    this.grain = Math.max(camera.right - camera.left, camera.top - camera.bottom) / this.size;
    this.at.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  }
}

/** Something that stands in the light. Its caster is the same shape without a surface. */
export interface Solid {
  readonly caster: Object3D;
  /** Draws only the copies within, or all of them. */
  choose?(within: Within | null): void;
}

const EMPTY = 'void main() { gl_FragColor = vec4(1.0); }';

/** The shape of a material without its surface. What has holes brings a fragment shader that knows them. */
export const casting = ({ vertexShader, uniforms, defines }: ShaderMaterial, fragmentShader = EMPTY): ShaderMaterial =>
  new ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines, side: DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 });

/** A caster for a mesh, or for many copies of it. */
export function casterOf(geometry: BufferGeometry, material: ShaderMaterial, matrices: Float32Array | null = null): Mesh {
  const mesh = matrices ? new InstancedMesh(geometry, material, matrices.length / 16) : new Mesh(geometry, material);
  if (matrices && mesh instanceof InstancedMesh) mesh.instanceMatrix = new InstancedBufferAttribute(matrices, 16);
  mesh.frustumCulled = false;
  return mesh;
}

/** Copies are never larger than this times their shape. */
const LARGEST = 1.4;

/** Many copies of a small thing. Hardly any of them reaches the surroundings of one visitor with its shadow; the others can be left out. */
export function crowdOf(geometry: BufferGeometry, material: ShaderMaterial, matrices: Float32Array): Solid {
  const caster = new InstancedMesh(geometry, material, matrices.length / 16);
  const chosen = new InstancedBufferAttribute(new Float32Array(matrices.length), 16);
  caster.instanceMatrix = chosen;
  caster.frustumCulled = false;
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere ?? new Sphere();
  const size = (center.length() + radius) * LARGEST;
  return {
    caster,
    choose(within) {
      let count = 0;
      for (let i = 0; i < matrices.length; i += 16) {
        if (within && !within(matrices[i + 12] ?? 0, matrices[i + 13] ?? 0, matrices[i + 14] ?? 0, size)) continue;
        for (let k = 0; k < 16; k++) chosen.array[count * 16 + k] = matrices[i + k] ?? 0;
        count++;
      }
      caster.count = count;
      caster.visible = count > 0;
      chosen.clearUpdateRanges();
      chosen.addUpdateRange(0, count * 16);
      chosen.needsUpdate = true;
    },
  };
}

/**
 * The shadows of the sun. The city stands still, so a picture of it is taken when the sun has moved, and a sharper one of the
 * surroundings when the visitor has. While both are out of date they take turns, so that no frame costs more than the others.
 * Only the boat has its picture taken in every frame.
 */
export class Shadows {
  readonly uniforms = {
    uSunFar: { value: null as DepthTexture | null }, uSunNear: { value: null as DepthTexture | null }, uSunBoat: { value: null as DepthTexture | null },
    uSunFarAt: { value: new Matrix4() }, uSunNearAt: { value: new Matrix4() }, uSunBoatAt: { value: new Matrix4() },
    uSunGrain: { value: new Vector3() },
  } satisfies Record<string, IUniform>;
  private readonly city = new Scene();
  private readonly solids: Solid[] = [];
  private readonly afloat = new Scene();
  private readonly corners: readonly Vector3[];
  private far: SunPicture | null = null;
  private near: SunPicture | null = null;
  private hull: SunPicture | null = null;
  /** Where the sun stood in each of them. */
  private readonly farFrom = new Vector3();
  private readonly nearFrom = new Vector3();
  private readonly middle = new Vector3(Infinity, 0, 0);
  private last: 'far' | 'near' = 'near';
  private tier = -1;

  /** `top` is the height of the tallest thing in the city. */
  constructor({ minX, maxX, minZ, maxZ }: Rect, top: number) {
    this.corners = [minX - 14, maxX + 14].flatMap((x) => [minZ - 14, maxZ + 14].flatMap((z) => [-2.5, top].map((y) => new Vector3(x, y, z))));
    this.city.matrixAutoUpdate = this.afloat.matrixAutoUpdate = false;
  }

  add(...solids: readonly Solid[]): void {
    for (const solid of solids) this.city.add(solid.caster);
    this.solids.push(...solids);
  }

  launch({ caster }: Solid): void {
    this.afloat.add(caster);
  }

  resize(tier: number): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.release();
    this.far = new SunPicture(tier >= 2 ? 4096 : 2048);
    this.near = tier >= 2 ? new SunPicture(2048) : null;
    this.hull = tier >= 1 ? new SunPicture(tier >= 2 ? 1024 : 512) : null;
    this.farFrom.set(0, 0, 0);
    this.nearFrom.set(0, 0, 0);
    this.middle.setX(Infinity);
    // A picture that has not been taken yet is no picture: some of them wait until somebody comes near.
    const { uSunFar, uSunNear, uSunBoat } = this.uniforms;
    uSunFar.value = uSunNear.value = uSunBoat.value = null;
  }

  /** Returns which picture of the city is new, the larger one if both are. With `wait` the city is not drawn unless it has to be. */
  draw(
    renderer: WebGLRenderer, key: Vector3, eye: Vector3, look: Vector3, boat: { readonly x: number; readonly y: number; readonly z: number } | null, wait: boolean,
  ): 'far' | 'near' | null {
    const { far, near, hull, uniforms, middle, farFrom, nearFrom } = this;
    const { uSunFar, uSunNear, uSunBoat, uSunFarAt, uSunNearAt, uSunBoatAt, uSunGrain } = uniforms;
    const close = near !== null && eye.y < HIGH;
    const flat = Math.hypot(look.x, look.z) || 1;
    const [x, z] = [eye.x + (look.x / flat) * CLOSE * 0.66, eye.z + (look.z / flat) * CLOSE * 0.66];
    const away = Math.hypot(x - middle.x, z - middle.z);
    const farOld = far !== null && farFrom.dot(key) < TURNED;
    const nearOld = close && (nearFrom.dot(key) < TURNED || away > STRIDE);
    const farGone = farOld && farFrom.dot(key) < LEAP;
    const nearGone = nearOld && (nearFrom.dot(key) < LEAP || away > CLOSE);
    const farTurn = farGone || (farOld && !wait && !nearGone && !(nearOld && this.last === 'far'));
    const nearTurn = nearGone || (nearOld && !wait && !farTurn);
    if (farTurn) {
      farFrom.copy(key);
      far.frame(key, this.corners);
      for (const solid of this.solids) solid.choose?.(null);
      far.draw(renderer, this.city);
      uSunFar.value = far.depth;
      uSunFarAt.value.copy(far.at);
      uSunGrain.value.x = far.grain;
    }
    if (nearTurn) {
      nearFrom.copy(key);
      middle.set(x, 3, z);
      near.centre(key, middle, CLOSE, 420, 90);
      const within = near.within();
      for (const solid of this.solids) solid.choose?.(within);
      near.draw(renderer, this.city);
      uSunNear.value = near.depth;
      uSunNearAt.value.copy(near.at);
    }
    uSunGrain.value.y = close ? near.grain : 0;
    if (farTurn || nearTurn) this.last = farTurn ? 'far' : 'near';
    uSunGrain.value.z = hull && boat ? hull.grain : 0;
    if (hull && boat) {
      hull.centre(key, new Vector3(boat.x, boat.y, boat.z), HULL, 14, 60);
      hull.draw(renderer, this.afloat);
      uSunBoat.value = hull.depth;
      uSunBoatAt.value.copy(hull.at);
      uSunGrain.value.z = hull.grain;
    }
    return farTurn ? 'far' : nearTurn ? 'near' : null;
  }

  dispose(): void {
    this.release();
    for (const scene of [this.city, this.afloat]) {
      scene.traverse((object) => {
        if (object instanceof Mesh) (object.material as ShaderMaterial).dispose();
        if (object instanceof InstancedMesh) object.dispose();
      });
      scene.clear();
    }
  }

  private release(): void {
    for (const picture of [this.far, this.near, this.hull]) picture?.dispose();
    this.far = this.near = this.hull = null;
  }
}

/** `float sunlit(vec3 world, vec3 normal)`: the share of the sun that reaches a place. */
export const SUNLIT = /* glsl */ `
  uniform highp sampler2DShadow uSunFar;
  uniform highp sampler2DShadow uSunNear;
  uniform highp sampler2DShadow uSunBoat;
  uniform mat4 uSunFarAt;
  uniform mat4 uSunNearAt;
  uniform mat4 uSunBoatAt;
  /** Metres that a point of each picture covers: city, surroundings, boat. Zero where there is no picture. */
  uniform vec3 uSunGrain;

  /** Three by three points with soft weights from four looks. See Castano, "Shadow Mapping Summary". */
  float lookAtSun(highp sampler2DShadow picture, vec3 at) {
    float size = float(textureSize(picture, 0).x);
    vec2 uv = at.xy * size;
    vec2 base = floor(uv + 0.5);
    vec2 st = uv + 0.5 - base;
    base = (base - 0.5) / size;
    vec2 w0 = 3.0 - 2.0 * st;
    vec2 w1 = 1.0 + 2.0 * st;
    vec2 p0 = base + ((2.0 - st) / w0 - 1.0) / size;
    vec2 p1 = base + (st / w1 + 1.0) / size;
    float z = min(at.z, 1.0);
    float sum = w0.x * w0.y * textureLod(picture, vec3(p0, z), 0.0) + w1.x * w0.y * textureLod(picture, vec3(p1.x, p0.y, z), 0.0);
    sum += w0.x * w1.y * textureLod(picture, vec3(p0.x, p1.y, z), 0.0) + w1.x * w1.y * textureLod(picture, vec3(p1, z), 0.0);
    return sum / 16.0;
  }

  float sunlit(vec3 world, vec3 normal) {
    float lean = 1.0 + 1.8 * (1.0 - clamp(dot(normal, uKey), 0.0, 1.0));
    float light = 1.0;
    float out1 = 1.0;
    if (uSunGrain.y > 0.0) {
      vec3 at = (uSunNearAt * vec4(world + normal * uSunGrain.y * lean, 1.0)).xyz;
      vec2 off = abs(at.xy - 0.5);
      out1 = smoothstep(0.44, 0.49, max(off.x, off.y));
      if (out1 < 1.0) light = lookAtSun(uSunNear, at);
    }
    if (out1 > 0.0) {
      vec3 at = (uSunFarAt * vec4(world + normal * uSunGrain.x * lean, 1.0)).xyz;
      vec2 off = abs(at.xy - 0.5);
      float far = max(off.x, off.y) < 0.498 ? lookAtSun(uSunFar, at) : 1.0;
      light = mix(light, far, out1);
    }
    if (uSunGrain.z > 0.0) {
      vec3 at = (uSunBoatAt * vec4(world + normal * uSunGrain.z * lean, 1.0)).xyz;
      vec2 off = abs(at.xy - 0.5);
      if (max(off.x, off.y) < 0.496 && at.z > 0.0) light = min(light, lookAtSun(uSunBoat, at));
    }
    return light;
  }
`;
