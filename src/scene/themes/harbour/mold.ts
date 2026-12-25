import { BufferAttribute, BufferGeometry } from 'three';

/** Surfaces a building or an object can be made of. The number travels to the shader with every vertex. */
export const PART = { wall: 0, concrete: 1, metal: 2, portal: 3, roof: 4, light: 5, glass: 6, dark: 7, sign: 8 } as const;
export type Part = number;

/** How a height is read: a share of the building, metres from the ground, from the roof, or from the step where a lower part of it ends. */
export type Level = number | { readonly up: number } | { readonly down: number } | { readonly step: number };

const toLevel = (level: Level): [value: number, anchor: number] =>
  typeof level === 'number' ? [level, 0] : 'up' in level ? [level.up, 1] : 'down' in level ? [-level.down, 2] : [level.step, 3];

export type Corner = readonly [x: number, y: Level, z: number];

/** Collects simple solids into one geometry with a material index per vertex. */
export class Mold {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly parts: number[] = [];
  private readonly anchors: number[] = [];

  /** A flat piece whose normal follows from its corners. They run counter-clockwise, seen from where it is seen. */
  facet(a: Corner, b: Corner, c: Corner, d: Corner, part: Part): this {
    const [p, q, r, s] = [a, b, c, d].map(([x, level, z]) => [x, toLevel(level)[0], z] as const);
    if (!p || !q || !r || !s) return this;
    // Diagonals, so that two corners may fall together.
    const [ux, uy, uz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const [vx, vy, vz] = [s[0] - q[0], s[1] - q[1], s[2] - q[2]];
    return this.quad(a, b, c, d, [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], part);
  }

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

  /** A curved skin through rows of points, with soft shading. Its front is where `rows × columns` points. Heights are read as `anchor` says. */
  skin(rows: readonly (readonly (readonly [number, number, number])[])[], part: Part, anchor = 0): this {
    const at = (r: number, c: number): readonly [number, number, number] => {
      const row = rows[Math.min(rows.length - 1, Math.max(0, r))] ?? [];
      return row[Math.min(row.length - 1, Math.max(0, c))] ?? [0, 0, 0];
    };
    const normal = (r: number, c: number): [number, number, number] => {
      const [a, b, d, e] = [at(r - 1, c), at(r + 1, c), at(r, c - 1), at(r, c + 1)];
      const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [e[0] - d[0], e[1] - d[1], e[2] - d[2]]] as [number[], number[]];
      const [ux = 0, uy = 0, uz = 0] = u;
      const [vx = 0, vy = 0, vz = 0] = v;
      const n: [number, number, number] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const length = Math.hypot(...n) || 1;
      return [n[0] / length, n[1] / length, n[2] / length];
    };
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < (rows[0]?.length ?? 0) - 1; c++) {
        for (const [i, j] of [[r, c], [r + 1, c], [r + 1, c + 1], [r, c], [r + 1, c + 1], [r, c + 1]] as const) {
          this.positions.push(...at(i, j));
          this.normals.push(...normal(i, j));
          this.parts.push(part);
          this.anchors.push(anchor);
        }
      }
    }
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
