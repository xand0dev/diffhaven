import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Point } from './hull.ts';

type Pair = readonly [number, number];

/** Collects curved skins, tubes and cushions into one geometry. Every vertex knows its material and its place on the skin. */
export class Joinery {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly parts: number[] = [];
  private readonly places: number[] = [];

  /**
   * A skin through rows of points. Its front is where `rows × columns` points, or the other side when `turned`.
   * `place` gives two numbers per point, for grain and seams. Skins that close on themselves are smooth where they meet.
   */
  skin(rows: readonly (readonly Point[])[], part: number, { turned = false, place = (r: number, c: number): Pair => [r, c], ring = false } = {}): this {
    const columns = rows[0]?.length ?? 0;
    const at = (r: number, c: number): Point => {
      const row = rows[Math.min(rows.length - 1, Math.max(0, r))] ?? [];
      const wrapped = ring ? (c + columns - 1) % (columns - 1) : Math.min(columns - 1, Math.max(0, c));
      return row[wrapped] ?? [0, 0, 0];
    };
    const [u, v, n] = [new Vector3(), new Vector3(), new Vector3()];
    const normals = rows.map((_, r) =>
      Array.from({ length: columns }, (__, c): Point => {
        const [a, b, d, e] = [at(r - 1, c), at(r + 1, c), at(r, c - 1), at(r, c + 1)];
        u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        v.set(e[0] - d[0], e[1] - d[1], e[2] - d[2]);
        // At a pole the row is a single point; its neighbour knows the way.
        if (v.lengthSq() < 1e-10) {
          const near = r === 0 ? 1 : r - 1;
          const [p, q] = [at(near, c - 1), at(near, c + 1)];
          v.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        }
        n.crossVectors(u, v).normalize();
        if (turned) n.negate();
        return [n.x, n.y, n.z];
      }),
    );
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < columns - 1; c++) {
        const corners: readonly Pair[] = [[r, c], [r + 1, c], [r + 1, c + 1], [r, c], [r + 1, c + 1], [r, c + 1]];
        for (const [i, j] of turned ? [...corners].reverse() : corners) {
          this.positions.push(...(rows[i]?.[j] ?? [0, 0, 0]));
          this.normals.push(...(normals[i]?.[j] ?? [0, 1, 0]));
          this.parts.push(part);
          this.places.push(...place(i, j));
        }
      }
    }
    return this;
  }

  /** The same thing to port and to starboard. */
  both(build: (side: 1 | -1) => void): this {
    build(1);
    build(-1);
    return this;
  }

  /** A tube along points. `radius` may change on the way; `flat` presses it into an oval. */
  tube(path: readonly Point[], radius: number | ((share: number) => number), part: number, sides = 10, closed = true): this {
    const [along, side, up, before] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    const rows = path.map((p, i): Point[] => {
      const [a, b] = [path[Math.max(0, i - 1)] ?? p, path[Math.min(path.length - 1, i + 1)] ?? p];
      along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      // The frame is carried on from the last ring, so the tube does not twist.
      if (i === 0) side.set(0, 1, 0).cross(along);
      else side.copy(before).addScaledVector(along, -before.dot(along));
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0).addScaledVector(along, -along.x);
      side.normalize();
      before.copy(side);
      up.crossVectors(along, side);
      const r = typeof radius === 'number' ? radius : radius(i / (path.length - 1));
      return Array.from({ length: sides + 1 }, (_, k): Point => {
        const angle = (k / sides) * 2 * Math.PI;
        const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
        return [p[0] + side.x * c + up.x * s, p[1] + side.y * c + up.y * s, p[2] + side.z * c + up.z * s];
      });
    });
    if (closed) {
      const [first, last] = [path[0], path[path.length - 1]];
      if (first && last) {
        rows.unshift(Array.from({ length: sides + 1 }, () => first));
        rows.push(Array.from({ length: sides + 1 }, () => last));
      }
    }
    return this.skin(rows, part, { turned: true, ring: true });
  }

  /** A cushion, a lamp or a hatch: `hard` 2 is an egg, 8 almost a box. */
  pad([x, y, z]: Point, [a, b, c]: Point, hard: number, part: number, bend: (p: Point) => Point = (p) => p, detail = 14): this {
    const power = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / hard);
    const rows = Array.from({ length: detail + 1 }, (_, j) =>
      Array.from({ length: detail * 2 + 1 }, (__, i): Point => {
        // Points gather at the edges, where the shape turns.
        const [around, over] = [(i / (detail * 2)) * 2 * Math.PI, (j / detail) * Math.PI];
        const s = Math.max(0, Math.sin(over)) ** (2 / hard);
        return bend([x + a * power(Math.cos(around)) * s, y - b * power(Math.cos(over)), z + c * power(Math.sin(around)) * s]);
      }),
    );
    return this.skin(rows, part, { ring: true });
  }

  ball(at: Point, r: number, part: number, detail = 8): this {
    return this.pad(at, [r, r, r], 2, part, undefined, detail);
  }

  /** A flat round face with its centre at 0 and its rim at 1 in the second number of `place`. */
  disc([x, y, z]: Point, facing: Point, r: number, part: number, tag = 0): this {
    const n = new Vector3(...facing).normalize();
    const side = new Vector3(0, 1, 0).cross(n);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const up = new Vector3().crossVectors(n, side);
    const rows = [0, 1].map((ring) =>
      Array.from({ length: 25 }, (_, i): Point => {
        const angle = (i / 24) * 2 * Math.PI;
        const [c, s] = [Math.cos(angle) * r * ring, Math.sin(angle) * r * ring];
        return [x + side.x * c + up.x * s, y + side.y * c + up.y * s, z + side.z * c + up.z * s];
      }),
    );
    return this.skin(rows, part, { place: (ring, i) => [tag + i / 25, ring] });
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(this.parts), 1));
    geometry.setAttribute('aPlace', new BufferAttribute(new Float32Array(this.places), 2));
    return geometry;
  }
}
