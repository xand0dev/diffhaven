import type { Character } from '../../../domain/types.ts';
import { STUFF } from '../harbour/shapes.ts';
import { LANDMARK_SHAPES } from '../landmarks.ts';
import type { Cube } from './cubes.ts';

/** Side of a cube of a landmark in metres. */
const EDGE = 0.72;

/** Light of each stuff in this look, and how much of it shines by itself. Red belongs to the files of the last commit and to nobody else. */
const STEEL: Readonly<Record<number, readonly [tone: number, white: number]>> = {
  [STUFF.paint]: [0.6, 0], [STUFF.stone]: [0.46, 0], [STUFF.metal]: [0.24, 0], [STUFF.wood]: [0.17, 0], [STUFF.leaf]: [0.1, 0], [STUFF.lamp]: [0.5, 1],
  [STUFF.glow]: [0.4, 0.6], [STUFF.dark]: [0.05, 0], [STUFF.cloth]: [0.8, 0], [STUFF.signal]: [0.34, 0], [STUFF.clay]: [0.12, 0],
};

const made = new Map<Character, readonly Cube[]>();

/** A landmark of the other looks, laid out in cubes around its foot: a cube wherever one of its surfaces passes. */
export function landmarkCubes(kind: Character): readonly Cube[] {
  const known = made.get(kind);
  if (known) return known;
  const shape = LANDMARK_SHAPES[kind]().build();
  const [position, part] = [shape.getAttribute('position'), shape.getAttribute('aPart')];
  const votes = new Map<string, { readonly at: readonly [number, number, number]; readonly by: Map<number, number> }>();
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((k) => [position.getX(k), position.getY(k), position.getZ(k)] as const);
    if (!a || !b || !c) continue;
    const long = Math.max(...[[a, b], [b, c], [c, a]].map(([p = a, q = a]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
    const steps = Math.max(1, Math.ceil(long / (EDGE * 0.45)));
    const stuff = Math.round(part.getX(i));
    for (let u = 0; u < steps; u++) {
      for (let v = 0; v < steps - u; v++) {
        const [s, t] = [(u + 1 / 3) / steps, (v + 1 / 3) / steps];
        const at = [0, 1, 2].map((axis) => Math.floor(((a[axis] ?? 0) * (1 - s - t) + (b[axis] ?? 0) * s + (c[axis] ?? 0) * t) / EDGE + (axis === 1 ? 0 : 0.5))) as [number, number, number];
        const key = at.join();
        const cell = votes.get(key) ?? { at, by: new Map<number, number>() };
        cell.by.set(stuff, (cell.by.get(stuff) ?? 0) + 1);
        votes.set(key, cell);
      }
    }
  }
  shape.dispose();
  const cubes = [...votes.values()].map(({ at: [i, j, k], by }): Cube => {
    const [stuff] = [...by].reduce((best, next) => (next[1] > best[1] ? next : best));
    const [tone, white] = STEEL[stuff] ?? [0.3, 0];
    const chance = Math.abs(Math.sin(i * 12.9 + j * 37.7 + k * 78.2));
    return { x: i * EDGE, y: (j + 0.5) * EDGE, z: k * EDGE, width: EDGE * 0.97, height: EDGE * 0.97, depth: EDGE * 0.97, tone: tone * (0.8 + 0.4 * chance), white, flight: 34 };
  });
  made.set(kind, cubes);
  return cubes;
}
