import { BufferAttribute, BufferGeometry } from 'three';

/** Surfaces a building or an object can be made of. The number travels to the shader with every vertex. */
export const PART = { wall: 0, concrete: 1, metal: 2, portal: 3, roof: 4, light: 5, glass: 6, dark: 7 } as const;
export type Part = (typeof PART)[keyof typeof PART];

/** How a height is read: a share of the building, metres from the ground, or metres from the roof. */
export type Level = number | { readonly up: number } | { readonly down: number };

const toLevel = (level: Level): [value: number, anchor: number] =>
  typeof level === 'number' ? [level, 0] : 'up' in level ? [level.up, 1] : [-level.down, 2];

type Corner = readonly [x: number, y: Level, z: number];

/** Collects simple solids into one geometry with a material index per vertex. */
export class Mold {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly parts: number[] = [];
  private readonly anchors: number[] = [];

  quad(a: Corner, b: Corner, c: Corner, d: Corner, normal: readonly [number, number, number], part: Part): this {
    for (const [x, level, z] of [a, b, c, a, c, d]) {
      const [y, anchor] = toLevel(level);
      this.positions.push(x, y, z);
      this.normals.push(...normal);
      this.parts.push(part);
      this.anchors.push(anchor);
    }
    return this;
  }

  /** An upright box without a floor, which nobody sees. */
  box(
    [x0, x1]: readonly [number, number],
    [y0, y1]: readonly [Level, Level],
    [z0, z1]: readonly [number, number],
    part: Part,
    top: Part = part,
  ): this {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], part);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], part);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], part);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], part);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], top);
    return this;
  }

  /** The underside of something that hangs in the air. */
  soffit(x: readonly [number, number], y: Level, z: readonly [number, number], part: Part): this {
    return this.quad([x[0], y, z[0]], [x[1], y, z[0]], [x[1], y, z[1]], [x[0], y, z[1]], [0, -1, 0], part);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(this.parts), 1));
    geometry.setAttribute('aAnchor', new BufferAttribute(new Float32Array(this.anchors), 1));
    return geometry;
  }
}
