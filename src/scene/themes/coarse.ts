import { BufferAttribute, BufferGeometry } from 'three';

/** Corners of a flat piece as six numbers of vertices: a, b, c and a, c, d. */
const PIECE = 6;

type Corners = readonly [number, number, number, number];

export interface Coarse {
  /** Smallest piece that is still worth drawing, in metres, for a vertex with this mark. */
  readonly grain: (mark: number) => number;
  /** The attribute whose first number tells what a vertex is made of. Different stuff is never mixed. */
  readonly mark: string;
  /** Pieces that turn to the eye have all corners in one place and their size in the normal. */
  readonly round?: (mark: number) => boolean;
}

/**
 * The same thing for the eye far away. Pieces below the grain give way to fewer and larger ones that cover the same area: of eight bars
 * a finger wide two are left, four fingers wide. Where the bars cannot be told apart, the railing is as dense as before, and so is a crown
 * with a third of its leaves.
 */
export function coarse(fine: BufferGeometry, { grain, mark, round = () => false }: Coarse): BufferGeometry {
  const index = fine.getIndex();
  const position = fine.getAttribute('position');
  const marks = fine.getAttribute(mark);
  const names = Object.keys(fine.attributes);
  const vertex = (i: number) => (index ? index.getX(i) : i);
  const count = index ? index.count : position.count;
  const out = new Map(names.map((name) => [name, [] as number[]]));
  /** Area that has been left out and not yet been given back, for every stuff. */
  const owed = new Map<number, number>();
  const at = (i: number): [number, number, number] => [position.getX(i), position.getY(i), position.getZ(i)];

  /** `move` gives the new place of a corner; everything else about it stays. */
  const emit = (corners: readonly number[], move: (corner: number, i: number) => readonly number[], grow = 1) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const i = corners[k] ?? 0;
      for (const name of names) {
        const from = fine.getAttribute(name);
        const to = out.get(name);
        if (name === 'position') to?.push(...move(k, i));
        else for (let c = 0; c < from.itemSize; c++) to?.push(from.getComponent(i, c) * (name === 'normal' ? grow : 1));
      }
    }
  };

  for (let i = 0; i + PIECE <= count; ) {
    const [a, b, c, d, e, f] = Array.from({ length: PIECE }, (_, k) => vertex(i + k)) as [number, number, number, number, number, number];
    const same = (p: number, q: number) => p === q || at(p).every((value, axis) => value === at(q)[axis]);
    // Two triangles that share their diagonal make a piece; at the poles of a ball there is only one.
    const [forth, back] = [same(c, e), same(b, f)];
    const whole = same(a, d) && (forth || back);
    const kind = Math.round(marks.getComponent(a, 0));
    const least = grain(kind);
    if (!whole) {
      emit([a, b, c, c], (_, j) => at(j));
      i += 3;
      continue;
    }
    i += PIECE;
    const corners: Corners = forth ? [a, b, c, f] : [a, e, b, c];
    if (round(kind)) {
      const share = (owed.get(kind) ?? 0.5) + 1 / least ** 2;
      owed.set(kind, share % 1);
      if (share >= 1) emit(corners, (_, j) => at(j), least);
      continue;
    }
    const { along, across } = measure(corners, at);
    if (along >= least && across >= least) {
      emit(corners, (_, j) => at(j));
      continue;
    }
    const [u, v] = [Math.max(along, least), Math.max(across, least)];
    const share = (owed.get(kind) ?? 0.5) + (along * across) / (u * v);
    owed.set(kind, share % 1);
    if (share < 1 || along === 0 || across === 0) continue;
    const [p, q, r, s] = [at(corners[0]), at(corners[1]), at(corners[2]), at(corners[3])];
    const middle = [0, 1, 2].map((k) => ((p[k] ?? 0) + (q[k] ?? 0) + (r[k] ?? 0) + (s[k] ?? 0)) / 4);
    const [lengthen, widen] = [u / along, v / across];
    emit(corners, (corner, j) => {
      const [x, y] = [corner === 0 || corner === 3 ? -1 : 1, corner < 2 ? -1 : 1];
      return at(j).map((value, k) => {
        const uk = ((q[k] ?? 0) + (r[k] ?? 0) - (p[k] ?? 0) - (s[k] ?? 0)) / 4;
        const vk = ((r[k] ?? 0) + (s[k] ?? 0) - (p[k] ?? 0) - (q[k] ?? 0)) / 4;
        return lengthen === 1 && widen === 1 ? value : (middle[k] ?? 0) + x * uk * lengthen + y * vk * widen;
      });
    });
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of out) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), fine.getAttribute(name).itemSize));
  return geometry;
}

/** Lengths of the middle lines of a piece. */
function measure([a, b, c, d]: Corners, at: (i: number) => [number, number, number]): { along: number; across: number } {
  const [p, q, r, s] = [at(a), at(b), at(c), at(d)];
  const line = (one: readonly [number[], number[]], other: readonly [number[], number[]]) =>
    Math.hypot(...[0, 1, 2].map((k) => ((one[0][k] ?? 0) + (one[1][k] ?? 0) - (other[0][k] ?? 0) - (other[1][k] ?? 0)) / 2));
  return { along: line([q, r], [p, s]), across: line([r, s], [p, q]) };
}

export const trianglesOf = (geometry: BufferGeometry): number => (geometry.getIndex()?.count ?? geometry.getAttribute('position').count) / 3;
