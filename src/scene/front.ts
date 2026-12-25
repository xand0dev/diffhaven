import { Color, ShaderMaterial, Vector4, type IUniform, type Material, type Object3D } from 'three';

/**
 * The edge of a change from one look to another. It starts at a point, spreads over the whole world, and takes it apart
 * cube by cube. Materials know nothing about it: a second copy of each is made for the time of the change, so that
 * nothing is paid for it before and after.
 */
export interface FrontUniforms {
  [name: string]: IUniform;
  /** Where the change began, along x and z, and how far it has come, in metres. */
  uFront: IUniform<Vector4>;
  /** Light of the edge itself, linear. */
  uEmber: IUniform<Color>;
}

export const createFront = (): FrontUniforms => ({ uFront: { value: new Vector4() }, uEmber: { value: new Color() } });

/** `leaving` is what the front eats, `arriving` what it leaves behind. */
export type Side = 'leaving' | 'arriving';

/** The define by which a vertex shader learns that its cubes have to fly. */
const DEFINES: Readonly<Record<Side, string>> = { leaving: 'FRONT_LEAVING', arriving: 'FRONT_ARRIVING' };

const CELLS = /* glsl */ `
  uniform vec4 uFront;
  uniform vec3 uEmber;
  float frontHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  /** Metres from the beginning of the change to the cube of space that holds a point. Far cubes are larger. */
  float frontAway(vec3 at) {
    float size = 0.4 * exp2(clamp(floor(log2(max(length(at.xz - uFront.xy), 1.0) / 8.0)), 0.0, 8.0));
    vec3 cell = floor((at + 0.137) / size);
    vec3 middle = (cell + 0.5) * size;
    return length(middle.xz - uFront.xy) + max(middle.y, 0.0) * 0.4 + frontHash(cell) * size * 5.0;
  }
  /** The sky has no distance. It turns overhead first and comes down to meet the edge at the horizon. */
  float frontAloft(vec3 dir) {
    vec3 cell = floor(normalize(dir) * 30.0);
    float up = clamp((cell.y + 0.5) / 30.0 * 1.7, 0.0, 1.0);
    return 30.0 * pow(80.0, 1.0 - up + frontHash(cell) * 0.16);
  }
`;

const PAINTED = /void\s+main\s*\(\s*\)/;

/** A copy of a material that exists on one side of the front only. Uniforms are shared with the original. */
function split(material: ShaderMaterial, side: Side, front: FrontUniforms): ShaderMaterial {
  const flies = material.defines?.FLIES !== undefined;
  const aloft = material.defines?.ALOFT !== undefined;
  const gone = side === 'leaving' ? 'away < 0.0' : 'away >= 0.0';
  const solid = !material.transparent;
  return new ShaderMaterial({
    uniforms: { ...material.uniforms, ...front },
    defines: { ...material.defines, [DEFINES[side]]: '' },
    glslVersion: material.glslVersion,
    side: material.side,
    transparent: material.transparent,
    blending: material.blending,
    depthTest: material.depthTest,
    depthWrite: material.depthWrite,
    alphaToCoverage: material.alphaToCoverage,
    polygonOffset: material.polygonOffset,
    polygonOffsetFactor: material.polygonOffsetFactor,
    polygonOffsetUnits: material.polygonOffsetUnits,
    // The place of a vertex is read back from the picture, so any vertex shader will do.
    vertexShader: `${CELLS}
      varying vec3 vFrontAt;
      ${material.vertexShader.replace(PAINTED, 'void placed()')}
      void main() {
        placed();
        vec3 seen = vec3(
          (gl_Position.x + projectionMatrix[2][0] * gl_Position.w) / projectionMatrix[0][0],
          (gl_Position.y + projectionMatrix[2][1] * gl_Position.w) / projectionMatrix[1][1], -gl_Position.w);
        vFrontAt = cameraPosition + seen * mat3(viewMatrix);
      }`,
    fragmentShader: `${CELLS}
      varying vec3 vFrontAt;
      ${material.fragmentShader.replace(PAINTED, 'void painted()')}
      void main() {
        float away = ${aloft ? 'frontAloft(vFrontAt - cameraPosition)' : 'frontAway(vFrontAt)'} - uFront.z;
        ${flies ? '' : `if (${gone}) discard;`}
        painted();
        ${solid ? 'float edge = max(1.0 - abs(away) / (1.2 + uFront.z * 0.07), 0.0); gl_FragColor.rgb += uEmber * edge * edge * edge;' : ''}
      }`,
  });
}

type Drawn = Object3D & { material: Material };
const isDrawn = (object: Object3D): object is Drawn => (object as Partial<Drawn>).material instanceof ShaderMaterial;

/** The second set of materials of one look. */
export class Costume {
  private readonly root: Object3D;
  private readonly side: Side;
  private readonly front: FrontUniforms;
  private readonly copies = new Map<Material, ShaderMaterial>();
  private readonly originals = new Map<Material, Material>();

  constructor(root: Object3D, side: Side, front: FrontUniforms) {
    this.root = root;
    this.side = side;
    this.front = front;
  }

  /** Also catches what was added since the last call. */
  wear(): void {
    this.root.traverse((object) => {
      if (!isDrawn(object) || this.originals.has(object.material)) return;
      const original = object.material as ShaderMaterial;
      let copy = this.copies.get(original);
      if (!copy) {
        copy = split(original, this.side, this.front);
        this.copies.set(original, copy);
        this.originals.set(copy, original);
      }
      object.material = copy;
    });
  }

  takeOff(): void {
    this.root.traverse((object) => {
      if (isDrawn(object)) object.material = this.originals.get(object.material) ?? object.material;
    });
  }

  dispose(): void {
    this.takeOff();
    for (const copy of this.copies.values()) copy.dispose();
  }
}
