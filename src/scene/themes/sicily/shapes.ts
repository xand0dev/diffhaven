import { Mold } from '../harbour/mold.ts';
import { bar, STUFF, turned } from '../harbour/shapes.ts';

/** What small things are made of. The first numbers are those of the harbour, so its shapes can be used here. */
export const WARE = {
  ...STUFF, linen: 11, fruit: 12, glaze: 13, net: 14, straw: 15, second: 16, iron: 17, chrome: 18, glass: 19, fur: 20, lava: 21, check: 22, water: 23, awn: 24, inner: 25,
} as const;

type Point = readonly [x: number, y: number, z: number];
const TURN = 2 * Math.PI;
/** Fruit in a box takes its kind from the tint of the box. */
const BY_TINT = 9;

/** A ball, or an egg. */
function blob(mold: Mold, [x, y, z]: Point, [a, b, c]: Point, part: number, pick = 0, around = 8, up = 5): Mold {
  return mold.skin(
    Array.from({ length: up + 1 }, (_, j) => {
      const v = (j / up - 0.5) * Math.PI;
      const flat = Math.max(0.04, Math.cos(v));
      return Array.from({ length: around + 1 }, (_, i): Point => {
        const u = (-i / around) * TURN;
        return [x + Math.sin(u) * flat * a, y + Math.sin(v) * b, z + Math.cos(u) * flat * c];
      });
    }),
    part, pick,
  );
}

/** A tyre on a painted hub, turning around a line along x. */
function wheel(mold: Mold, [x, y, z]: Point, r: number, half: number): void {
  const ring = (dx: number, rr: number) => Array.from({ length: 15 }, (_, i): Point => {
    const a = (i / 14) * TURN;
    return [x + dx, y + Math.sin(a) * rr, z + Math.cos(a) * rr];
  });
  mold.skin([ring(-half, r * 0.56), ring(-half, r * 0.88), ring(-half * 0.5, r), ring(half * 0.5, r), ring(half, r * 0.88), ring(half, r * 0.56)], WARE.dark);
  mold.skin([ring(half * 0.7, r * 0.6), ring(half * 0.95, r * 0.24), ring(half * 0.95, 0.004)], WARE.paint);
  mold.skin([ring(-half * 0.95, 0.004), ring(-half * 0.95, r * 0.24), ring(-half * 0.7, r * 0.6)], WARE.paint);
}

/** A line of bars through points. */
function rod(mold: Mold, points: readonly Point[], r: number, part: number, sides = 4): Mold {
  points.forEach((point, i) => {
    const next = points[i + 1];
    if (next) bar(mold, point, next, r, part, sides);
  });
  return mold;
}

/** A chair with a straw seat. It looks along +z before it is turned. */
function chair(mold: Mold, x: number, z: number, turn: number): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (px: number, y: number, pz: number): Point => [x + c * px + s * pz, y, z - s * px + c * pz];
  for (const [px, pz, top] of [[-0.18, 0.18, 0.47], [0.18, 0.18, 0.47], [-0.18, -0.18, 0.94], [0.18, -0.18, 0.94]] as const) bar(mold, at(px, 0, pz), at(px, top, pz * (top > 0.5 ? 1.18 : 1)), 0.018, WARE.signal, 4);
  mold.quad(at(-0.2, 0.47, 0.2), at(0.2, 0.47, 0.2), at(0.2, 0.47, -0.2), at(-0.2, 0.47, -0.2), [0, 1, 0], WARE.straw);
  for (const [a, b] of [[[-0.19, 0.19], [0.19, 0.19]], [[0.19, 0.19], [0.19, -0.19]], [[0.19, -0.19], [-0.19, -0.19]], [[-0.19, -0.19], [-0.19, 0.19]]] as const) {
    bar(mold, at(a[0], 0.45, a[1]), at(b[0], 0.45, b[1]), 0.022, WARE.straw, 4);
    bar(mold, at(a[0], 0.2, a[1]), at(b[0], 0.2, b[1]), 0.011, WARE.signal, 3);
  }
  for (const y of [0.64, 0.77, 0.9]) bar(mold, at(-0.18, y, -0.2), at(0.18, y, -0.2), 0.021, WARE.signal, 4);
}

/** A table laid for two: a checked cloth, a carafe and a bowl of lemons. */
function laidTable(mold: Mold): void {
  const [h, r] = [0.75, 0.42];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) bar(mold, [x * 0.33, 0, z * 0.33], [x * 0.33, h, z * 0.33], 0.02, WARE.wood, 4);
  mold.box([-r, r], [h - 0.26, h], [-r, r], WARE.check);
  turned(mold, [0.1, -0.14], [[h, 0.05], [h + 0.1, 0.06], [h + 0.2, 0.025], [h + 0.28, 0.035]], WARE.glass, 8);
  turned(mold, [-0.12, 0.08], [[h, 0.06], [h + 0.07, 0.13], [h + 0.075, 0.12], [h + 0.03, 0.05]], WARE.glaze, 10);
  for (const [x, y, z] of [[-0.16, 0.08, 0.06], [-0.08, 0.08, 0.1], [-0.12, 0.13, 0.07]] as const) blob(mold, [x, h + y, z], [0.045, 0.035, 0.035], WARE.fruit, 0, 6, 4);
  chair(mold, -0.72, 0.04, Math.PI / 2);
  chair(mold, 0.74, -0.05, -Math.PI / 2 + 0.25);
}

/** A sunshade of eight panels, two colours by turns. */
function shade(mold: Mold, r: number, y: number): void {
  bar(mold, [0, 0.7, 0], [0, y + 0.5, 0], 0.024, WARE.wood, 6);
  const ring = (rr: number, yy: number) => (i: number): Point => [Math.sin((i / 8) * TURN) * rr, yy, Math.cos((i / 8) * TURN) * rr];
  const [rim, middle, top] = [ring(r, y), ring(r * 0.62, y + 0.27), ring(0.02, y + 0.42)];
  for (let i = 0; i < 8; i++) {
    const part = i % 2 ? WARE.cloth : WARE.awn;
    mold.facet(rim(i), rim(i + 1), middle(i + 1), middle(i), part).facet(middle(i), middle(i + 1), top(i + 1), top(i), part);
    const [a, b] = [rim(i), rim(i + 1)];
    mold.facet([a[0], y - 0.17, a[2]], [b[0], y - 0.17, b[2]], b, a, part);
    bar(mold, [0, y + 0.06, 0], [a[0] * 0.8, y + 0.12, a[2] * 0.8], 0.008, WARE.wood, 3);
  }
}

export function parasol(): Mold {
  const mold = new Mold();
  laidTable(mold);
  shade(mold, 1.28, 2.16);
  return mold;
}

/** A canopy over a shop door; the wall is at z = 0. */
export function awning(): Mold {
  const mold = new Mold();
  const [n, w] = [9, 0.98];
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w + (2 * w * i) / n, -w + (2 * w * (i + 1)) / n];
    const part = i % 2 ? WARE.cloth : WARE.awn;
    mold.facet([a, 0, 0.98], [b, 0, 0.98], [b, 0.36, 0.44], [a, 0.36, 0.44], part).facet([a, 0.36, 0.44], [b, 0.36, 0.44], [b, 0.52, 0], [a, 0.52, 0], part);
    mold.facet([a, -0.18, 0.98], [(a + b) / 2, -0.24, 0.98], [b, -0.18, 0.98], [b, 0, 0.98], part).facet([a, -0.18, 0.98], [b, -0.18, 0.98], [b, 0, 0.98], [a, 0, 0.98], part);
  }
  for (const x of [-w, w]) rod(mold, [[x, 0.02, 0.96], [x, 0.02, 0.05], [x, 0.5, 0.02]], 0.013, WARE.iron);
  return mold;
}

/** A balcony of stone with an iron railing that bulges over the street, to leave room for wide skirts. The wall is at z = 0. */
export function balcony(): Mold {
  const mold = new Mold();
  const [w, d] = [0.86, 0.86];
  mold.box([-w, w], [-0.14, -0.05], [0, d], WARE.stone).box([-w - 0.04, w + 0.04], [-0.06, 0], [0, d + 0.04], WARE.stone).soffit([-w, w], -0.14, [0, d], WARE.stone);
  const curl = [[-0.14, 0.7], [-0.26, 0.66], [-0.34, 0.48], [-0.42, 0.3], [-0.56, 0.24], [-0.66, 0.1], [-0.7, 0]] as const;
  for (const x of [-0.6, 0.6]) {
    curl.forEach(([y, z], i) => {
      const next = curl[i + 1];
      if (!next) return;
      const [a, b] = [x - 0.085, x + 0.085];
      mold.facet([a, next[0], next[1]], [b, next[0], next[1]], [b, y, z], [a, y, z], WARE.stone);
      mold.facet([b, next[0], next[1]], [b, next[0], 0], [b, y, 0], [b, y, z], WARE.stone).facet([a, next[0], 0], [a, next[0], next[1]], [a, y, z], [a, y, 0], WARE.stone);
    });
  }
  const belly = [[0, 0], [0.14, 0.09], [0.36, 0.13], [0.66, 0.03], [1.02, 0]] as const;
  const post = (x: number, z: number, dx: number, dz: number) => rod(mold, belly.map(([y, out]): Point => [x + dx * out, y, z + dz * out]), 0.0095, WARE.iron, 3);
  for (let i = 0; i <= 12; i++) post(-0.82 + (1.64 * i) / 12, 0.82, 0, 1);
  for (const side of [-1, 1]) for (let i = 1; i <= 5; i++) post(side * 0.82, 0.82 - i * 0.145, side, 0);
  for (const [y, r] of [[1.02, 0.021], [0.07, 0.012]] as const) rod(mold, [[-0.82, y, 0], [-0.82, y, 0.82], [0.82, y, 0.82], [0.82, y, 0]], r, WARE.iron);
  return mold;
}

/** A wooden box with fruit up to the brim. */
function boxOf(mold: Mold, [x, y, z]: Point, [a, b, c]: Point, pick: number): void {
  mold.box([x - a, x + a], [y, y + b * 0.8], [z - c, z + c], WARE.wood, WARE.dark);
  for (const side of [-1, 1]) {
    mold.box([x - a - 0.012, x + a + 0.012], [y + b * 0.72, y + b * 1.02], [z + side * c - 0.012, z + side * c + 0.012], WARE.wood);
    mold.box([x + side * a - 0.012, x + side * a + 0.012], [y + b * 0.72, y + b * 1.02], [z - c, z + c], WARE.wood);
  }
  const [columns, rows] = [Math.max(2, Math.round(a / 0.075)), Math.max(2, Math.round(c / 0.075))];
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const lift = 0.03 * Math.sin(i * 2.3 + j * 1.7);
      blob(mold, [x + ((i + 0.5) / columns - 0.5) * 1.86 * a, y + b * 0.98 + lift, z + ((j + 0.5) / rows - 0.5) * 1.86 * c], [0.072, 0.056, 0.058], WARE.fruit, pick, 6, 4);
    }
  }
}

/** Lemons or oranges from the garden, on their way to the boat. */
export function crates(): Mold {
  const mold = new Mold();
  boxOf(mold, [-0.36, 0, 0], [0.3, 0.3, 0.21], BY_TINT);
  boxOf(mold, [0.33, 0, 0.05], [0.3, 0.3, 0.21], BY_TINT);
  boxOf(mold, [-0.02, 0.33, 0], [0.3, 0.3, 0.21], BY_TINT);
  return mold;
}

/** A market stall. Buyers stand at +z. */
export function stall(): Mold {
  const mold = new Mold();
  for (const x of [-1.2, 1.2]) for (const z of [-0.6, 0.55]) bar(mold, [x, 0, z], [x, 2.35 - z * 0.3, z], 0.03, WARE.wood, 5);
  mold.box([-1.28, 1.28], [0.5, 0.56], [-0.55, 0.55], WARE.wood);
  for (const [i, pick] of [0, 1, 2, 3, 4, 1, 0, 2].entries()) boxOf(mold, [-0.93 + (i % 4) * 0.62, i < 4 ? 0.56 : 0.78, i < 4 ? 0.3 : -0.16], [0.28, 0.2, 0.2], pick);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const [a, b] = [-1.45 + (2.9 * i) / n, -1.45 + (2.9 * (i + 1)) / n];
    const part = i % 2 ? WARE.cloth : WARE.awn;
    mold.facet([a, 2.02, 1.02], [b, 2.02, 1.02], [b, 2.56, -0.72], [a, 2.56, -0.72], part).facet([a, 1.84, 1.02], [b, 1.84, 1.02], [b, 2.02, 1.02], [a, 2.02, 1.02], part);
  }
  turned(mold, [1, 0.46], [[0.9, 0.09], [1.12, 0.09], [1.13, 0.11], [1.16, 0.11]], WARE.chrome, 10);
  return mold;
}

/** The scooter of somebody who is in the bar. It points along +z. */
export function vespa(): Mold {
  const mold = new Mold();
  wheel(mold, [0, 0.21, -0.56], 0.21, 0.05);
  wheel(mold, [0, 0.21, 0.63], 0.21, 0.05);
  // Tail with a cheek on either side, floor, and the shield that bends forward around the knees.
  blob(mold, [0, 0.5, -0.46], [0.17, 0.22, 0.42], WARE.signal, 0, 12, 7);
  for (const side of [-1, 1]) blob(mold, [side * 0.16, 0.42, -0.52], [0.12, 0.17, 0.3], WARE.signal, 0, 10, 6);
  mold.box([-0.17, 0.17], [0.23, 0.29], [-0.24, 0.34], WARE.signal);
  const shield = Array.from({ length: 7 }, (_, r) => {
    const t = r / 6;
    const half = 0.17 + 0.09 * Math.sin(Math.PI * Math.min(1, t * 1.1));
    return Array.from({ length: 8 }, (_, c): Point => {
      const s = (c / 7) * 2 - 1;
      return [-s * half, 0.27 + 0.64 * t, 0.34 + 0.14 * t + 0.1 * (1 - s * s)];
    });
  });
  mold.skin(shield.map((row) => [...row].reverse()), WARE.signal);
  blob(mold, [0, 0.29, 0.62], [0.09, 0.16, 0.25], WARE.signal, 0, 10, 6);
  bar(mold, [0, 0.36, 0.6], [0, 0.98, 0.44], 0.035, WARE.signal, 7);
  rod(mold, [[-0.31, 1.03, 0.34], [-0.12, 0.99, 0.42], [0.12, 0.99, 0.42], [0.31, 1.03, 0.34]], 0.022, WARE.signal, 6);
  for (const side of [-1, 1]) bar(mold, [side * 0.31, 1.03, 0.34], [side * 0.41, 1.04, 0.31], 0.024, WARE.dark, 6);
  blob(mold, [0, 1.02, 0.46], [0.085, 0.08, 0.1], WARE.signal, 0, 10, 6);
  blob(mold, [0, 1.02, 0.535], [0.06, 0.06, 0.03], WARE.chrome, 0, 10, 4);
  blob(mold, [0, 0.77, -0.36], [0.14, 0.07, 0.32], WARE.clay, 0, 10, 5);
  blob(mold, [0, 0.5, -0.9], [0.05, 0.04, 0.02], WARE.fruit, 2, 6, 4);
  bar(mold, [0.12, 0.25, -0.1], [0.24, 0, -0.14], 0.014, WARE.chrome, 4);
  rod(mold, [[0.27, 1.03, 0.35], [0.33, 1.24, 0.34]], 0.007, WARE.chrome, 3);
  blob(mold, [0.35, 1.27, 0.34], [0.05, 0.035, 0.012], WARE.chrome, 0, 8, 4);
  return mold;
}

/** A van on three wheels, full of lemons. It points along +z. */
export function ape(): Mold {
  const mold = new Mold();
  wheel(mold, [0, 0.23, 1.02], 0.23, 0.06);
  for (const side of [-1, 1]) wheel(mold, [side * 0.56, 0.24, -0.72], 0.24, 0.07);
  mold.box([-0.5, 0.5], [0.3, 0.4], [-1.35, 1], WARE.dark);
  // The cab: a rounded nose, a screen that leans back, two doors.
  const line = [[0.34, 1.16], [0.62, 1.3], [0.88, 1.24], [1.42, 0.98], [1.56, 0.8], [1.58, 0.34]] as const;
  const half = (y: number) => (y < 0.9 ? 0.6 : 0.6 - (y - 0.9) * 0.1);
  mold.skin(line.map(([y, z]) => Array.from({ length: 9 }, (_, c): Point => {
    const s = (c / 8) * 2 - 1;
    return [s * half(y), y, z - 0.16 * Math.abs(s) ** 3];
  })).map((row) => row.reverse()).reverse(), WARE.signal);
  mold.facet([-0.45, 0.94, 1.222], [0.45, 0.94, 1.222], [0.43, 1.38, 1.012], [-0.43, 1.38, 1.012], WARE.glass);
  for (const side of [-1, 1]) {
    const x = (y: number) => side * half(y);
    const wall = (y0: number, y1: number, z0: number, z1: number, z2: number, z3: number, part: number, out = 0) => {
      const [a, b, c, d]: Point[] = [[x(y0) + side * out, y0, z0], [x(y0) + side * out, y0, z1], [x(y1) + side * out, y1, z2], [x(y1) + side * out, y1, z3]] as [Point, Point, Point, Point];
      if (a && b && c && d) if (side < 0) mold.facet(a, b, c, d, part); else mold.facet(b, a, d, c, part);
    };
    wall(0.34, 0.9, 0.34, 1.08, 1.08, 0.34, WARE.signal);
    wall(0.9, 1.58, 0.34, 1.08, 0.66, 0.34, WARE.signal);
    wall(0.95, 1.42, 0.44, 1, 0.8, 0.44, WARE.glass, 0.006);
    blob(mold, [side * 0.38, 0.66, 1.2], [0.1, 0.1, 0.08], WARE.chrome, 0, 10, 5);
  }
  mold.facet([0.6, 0.34, 0.34], [-0.6, 0.34, 0.34], [-0.54, 1.58, 0.34], [0.54, 1.58, 0.34], WARE.signal);
  mold.box([-0.66, 0.66], [0.44, 0.5], [-1.45, 0.26], WARE.wood);
  for (const [xs, zs] of [[[-0.66, -0.62], [-1.45, 0.26]], [[0.62, 0.66], [-1.45, 0.26]], [[-0.66, 0.66], [-1.45, -1.41]], [[-0.66, 0.66], [0.22, 0.26]]] as const) mold.box(xs, [0.5, 0.82], zs, WARE.signal);
  mold.box([-0.62, 0.62], [0.5, 0.7], [-1.41, 0.22], WARE.fruit);
  for (let i = 0; i < 70; i++) {
    const [u, v] = [(i * 0.754878) % 1, (i * 0.56984) % 1];
    const heap = (1 - Math.abs(u - 0.5) * 2) * (1 - Math.abs(v - 0.5) * 2);
    blob(mold, [(u - 0.5) * 1.14, 0.72 + 0.34 * heap ** 0.7, -0.6 + (v - 0.5) * 1.5], [0.08, 0.062, 0.064], WARE.fruit, BY_TINT, 6, 4);
  }
  return mold;
}

/** A wooden boat of the fishermen, pointed at both ends and painted in four colours, with eyes that find the way home. The bow is at +z. */
export function gozzo(): Mold {
  const mold = new Mold();
  const beam = (t: number) => 0.98 * Math.sin(Math.PI * Math.min(1, Math.max(0, 0.02 + 0.96 * t))) ** 0.58;
  const sheer = (t: number) => 0.52 + 0.34 * Math.max(0, t - 0.45) ** 1.6 / 0.38 + 0.2 * Math.max(0, 0.45 - t) ** 1.7 / 0.25;
  const at = (t: number, v: number, side: number, thick = 0): Point => {
    const y = -0.34 + (sheer(t) + 0.34) * v;
    const z = -2.7 + 5.4 * t;
    // Both stems lean outwards.
    return [side * Math.max(0, beam(t) * (1 - (1 - v) ** 2.3) ** 0.72 - thick), y, z + (t > 0.5 ? 1 : -1) * Math.abs(2 * t - 1) ** 5 * 0.26 * v];
  };
  const steps = 18;
  for (const side of [1, -1]) {
    const band = (from: number, to: number, part: number, rows = 2, thick = 0, inside = false, pick = 0) => mold.skin(
      Array.from({ length: steps + 1 }, (_, i) => {
        const row = Array.from({ length: rows + 1 }, (_, j) => at(i / steps, from + ((to - from) * j) / rows, side, thick));
        return side > 0 !== inside ? row.reverse() : row;
      }), part, pick);
    band(0, 0.44, WARE.second, 4);
    band(0.44, 0.5, WARE.paint, 1);
    band(0.5, 0.78, WARE.signal);
    band(0.78, 0.86, WARE.fruit, 1);
    band(0.86, 0.95, WARE.paint, 1);
    band(0.95, 1, WARE.wood, 1, -0.02);
    band(0.12, 1, WARE.inner, 5, 0.05, true);
    // The rim between the two skins.
    mold.skin(Array.from({ length: steps + 1 }, (_, i) => {
      const [out, into] = [at(i / steps, 1, side, -0.02), at(i / steps, 1, side, 0.05)];
      return side > 0 ? [out, into] : [into, out];
    }), WARE.wood);
    const [ex, ey, ez] = at(0.87, 0.66, side);
    blob(mold, [ex, ey, ez], [0.05, 0.075, 0.12], WARE.cloth, 0, 8, 5);
    blob(mold, [ex + side * 0.035, ey, ez + 0.02], [0.03, 0.04, 0.05], WARE.dark, 0, 7, 4);
    bar(mold, [side * 0.5, 0.42, -1.7], [side * 0.34, 0.5, 1.5], 0.022, WARE.wood, 5);
    mold.box([side * 0.34 - 0.07, side * 0.34 + 0.07], [0.49, 0.515], [1.4, 1.95], WARE.wood);
  }
  mold.skin(Array.from({ length: 13 }, (_, i) => {
    const t = 0.12 + (0.76 * i) / 12;
    const [x, , z] = at(t, 0.34, 1, 0.05);
    return [[x, -0.06, z], [-x, -0.06, z]] as Point[];
  }), WARE.wood);
  for (const t of [0.26, 0.48, 0.7]) {
    const [x, , z] = at(t, 0.8, 1, 0.05);
    mold.box([-x, x], [0.32, 0.37], [z - 0.13, z + 0.13], WARE.wood);
  }
  mold.skin(Array.from({ length: 6 }, (_, i) => {
    const t = 0.82 + 0.175 * (i / 5);
    return [at(t, 0.95, 1, 0.04), at(t, 0.95, -1, 0.04)];
  }), WARE.second);
  for (const [t, y] of [[0.998, 0.3], [0.002, 0.18]] as const) {
    const [, top, z] = at(t, 1, 1);
    bar(mold, [0, -0.1, z - (t > 0.5 ? 0.16 : -0.16)], [0, top + y, z], 0.045, WARE.signal, 5);
  }
  return mold;
}

/** Nets that dry on the quay, with their floats. */
export function nets(): Mold {
  const mold = new Mold();
  const rows = Array.from({ length: 6 }, (_, j) => Array.from({ length: 17 }, (_, i): Point => {
    const [a, v] = [(-(i % 16) / 16) * TURN, j / 5];
    const r = (0.95 - 0.86 * v ** 1.5) * (1 + 0.14 * Math.sin(a * 3 + j) + 0.08 * Math.sin(a * 5 - j * 1.4));
    return [Math.sin(a) * r * 1.2, 0.46 * v ** 0.8 + 0.05 * Math.sin(a * 4 + j * 2) * (1 - v), Math.cos(a) * r * 0.8];
  }));
  mold.skin(rows, WARE.net);
  for (let i = 0; i < 15; i++) {
    const [a, r] = [i * 2.4, 0.25 + 0.66 * ((i * 0.618) % 1)];
    blob(mold, [Math.sin(a) * r * 1.16, 0.5 * (1 - r) + 0.12, Math.cos(a) * r * 0.78], [0.075, 0.055, 0.055], WARE.fruit, 1, 6, 4);
  }
  return mold;
}

/** The wash of a family of five between two houses. The line is at y = 0 and four and a half metres long. */
export function washing(): Mold {
  const mold = new Mold();
  bar(mold, [-2.3, 0.01, 0], [2.3, 0.01, 0], 0.007, WARE.iron, 3);
  const cloth = (x0: number, x1: number, drop: number, pick: number, z = 0, top = 0) => {
    const columns = Math.max(2, Math.round((x1 - x0) / 0.17));
    mold.skin(Array.from({ length: 6 }, (_, r) => Array.from({ length: columns + 1 }, (_, c): Point => {
      const x = x0 + ((x1 - x0) * c) / columns;
      return [x, -top - ((drop - top) * r) / 5, z + 0.03 * Math.sin(x * 9 + r)];
    })), WARE.linen, pick);
  };
  cloth(-2.08, -0.98, 1.24, 1);
  cloth(-0.86, -0.5, 0.62, 5);
  cloth(-0.45, -0.1, 0.55, 2);
  // A shirt and a pair of trousers.
  cloth(0.06, 0.92, 0.25, 7);
  cloth(0.26, 0.72, 0.72, 7, 0.012);
  cloth(1.04, 1.44, 0.2, 4);
  cloth(1.04, 1.22, 0.95, 4, 0.012, 0.16);
  cloth(1.26, 1.44, 0.95, 4, 0.012, 0.16);
  cloth(1.56, 2.1, 0.86, 3);
  for (const x of [-2.02, -1.5, -1.04, -0.8, -0.56, -0.4, -0.15, 0.3, 0.68, 1.1, 1.38, 1.62, 2.04]) mold.box([x - 0.012, x + 0.012], [-0.06, 0.05], [-0.018, 0.018], WARE.wood);
  return mold;
}

/** A bench covered with majolica. One looks along +z from it. */
export function tiledBench(): Mold {
  const mold = new Mold();
  mold.box([-1, 1], [0, 0.4], [-0.28, 0.24], WARE.glaze).box([-1.04, 1.04], [0.4, 0.46], [-0.3, 0.28], WARE.stone);
  const top = (x: number) => 0.86 + 0.16 * Math.cos((x * Math.PI) / 1.1);
  for (let i = 0; i < 10; i++) {
    const [a, b] = [-1 + i * 0.2, -0.8 + i * 0.2];
    mold.facet([a, 0.46, -0.2], [b, 0.46, -0.2], [b, top(b), -0.24], [a, top(a), -0.24], WARE.glaze);
    mold.facet([b, 0.1, -0.34], [a, 0.1, -0.34], [a, top(a), -0.34], [b, top(b), -0.34], WARE.glaze);
    mold.facet([a, top(a), -0.23], [b, top(b), -0.23], [b, top(b) + 0.02, -0.35], [a, top(a) + 0.02, -0.35], WARE.stone);
  }
  for (const x of [-1.04, 1.04]) {
    mold.box([x - 0.07, x + 0.07], [0, 0.66], [-0.36, 0.26], WARE.stone);
    turned(mold, [x, 0.14], [[0.66, 0.1], [0.72, 0.12], [0.8, 0.09], [0.86, 0.01]], WARE.stone, 9);
  }
  return mold;
}

/** A basin with a bowl over it and a green pine cone of glazed clay on top, which wishes everybody luck. */
export function fountain(): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 2], [0.12, 2], [0.13, 1.8], [0.5, 1.74], [0.56, 1.88], [0.64, 1.88], [0.64, 1.62], [0.3, 1.58]], WARE.stone, 28);
  turned(mold, [0, 0], [[0.14, 1.772], [0.48, 1.752]], WARE.glaze, 28);
  turned(mold, [0, 0], [[0.3, 0.42], [0.7, 0.3], [0.9, 0.16], [1.3, 0.14], [1.4, 0.24], [1.44, 0.24]], WARE.stone, 14);
  turned(mold, [0, 0], [[1.4, 0.2], [1.5, 0.6], [1.66, 0.84], [1.72, 0.86], [1.72, 0.78], [1.6, 0.6]], WARE.stone, 22);
  const disc = (r: number, y: number) => mold.skin([Array.from({ length: 25 }, (_, i): Point => [Math.sin((-i / 24) * TURN) * r, y, Math.cos((-i / 24) * TURN) * r]), Array.from({ length: 25 }, (): Point => [0, y + 0.0001, 0])], WARE.water);
  disc(1.63, 0.52);
  disc(0.8, 1.66);
  turned(mold, [0, 0], [[1.6, 0.12], [1.8, 0.1], [1.84, 0.16], [1.95, 0.22], [2.12, 0.21], [2.32, 0.13], [2.44, 0.01]], WARE.second, 10);
  for (let i = 0; i < 8; i++) {
    const [s, c] = [Math.sin((i / 8) * TURN), Math.cos((i / 8) * TURN)];
    rod(mold, Array.from({ length: 6 }, (_, k): Point => { const t = k / 5; const r = 0.82 + 0.46 * t; return [s * r, 1.7 + 0.16 * t - 1.34 * t * t, c * r]; }), 0.014, WARE.water, 4);
  }
  return mold;
}

/** Metres between the two posts of a garland before it is stretched over a canal. */
export const GARLAND = 15;

/** Little flags on a line between two posts, over the heads of those who pass in a boat. */
export function garland(): Mold {
  const mold = new Mold();
  const at = (t: number): Point => [(t - 0.5) * GARLAND, 6.6 - 1.25 * Math.sin(Math.PI * t), 0];
  for (const side of [-1, 1]) {
    turned(mold, [(side * GARLAND) / 2, 0], [[0, 0.13], [0.1, 0.13], [0.5, 0.07], [6.8, 0.045]], WARE.wood, 7);
    turned(mold, [(side * GARLAND) / 2, 0], [[6.78, 0.02], [6.84, 0.1], [6.96, 0.1], [7.04, 0.01]], WARE.glaze, 8);
  }
  const count = 26;
  for (let i = 0; i < count; i++) {
    const [a, b] = [at(i / count), at((i + 1) / count)];
    bar(mold, a, b, 0.012, WARE.wood, 3);
    const [x0, x1] = [a[0] + 0.06, b[0] - 0.06];
    const part = [WARE.cloth, WARE.signal, WARE.fruit, WARE.second][i % 4] ?? WARE.cloth;
    const [y0, y1] = [a[1] - 0.02, b[1] - 0.02];
    const tip: Point = [(x0 + x1) / 2, (y0 + y1) / 2 - 0.62, 0.06 * Math.sin(i * 2.1)];
    mold.facet([x0, y0, 0], tip, tip, [x1, y1, 0], part);
  }
  return mold;
}

/** Two beds of canvas under a sunshade, for a beach. */
export function sunbeds(): Mold {
  const mold = new Mold();
  bar(mold, [0, -0.3, 0], [0, 2.36, 0], 0.026, WARE.wood, 6);
  shade(mold, 1.35, 2.3);
  for (const x of [-0.95, 0.95]) {
    mold.box([x - 0.32, x + 0.32], [0.24, 0.31], [-0.45, 1.05], WARE.awn);
    mold.facet([x - 0.32, 0.31, -0.45], [x + 0.32, 0.31, -0.45], [x + 0.32, 0.72, -0.98], [x - 0.32, 0.72, -0.98], WARE.awn);
    for (const z of [-0.4, 0.95]) for (const side of [-0.28, 0.28]) bar(mold, [x + side, -0.1, z], [x + side, 0.27, z], 0.02, WARE.wood, 4);
  }
  return mold;
}

/** A chimney under a little roof of its own. */
export function chimney(): Mold {
  const mold = new Mold().box([-0.3, 0.3], [0, 1], [-0.26, 0.26], WARE.paint).box([-0.35, 0.35], [0.96, 1.02], [-0.31, 0.31], WARE.stone);
  for (const x of [-0.24, 0, 0.24]) for (const z of [-0.2, 0.2]) mold.box([x - 0.04, x + 0.04], [1.02, 1.18], [z - 0.05, z + 0.05], WARE.paint);
  mold.facet([-0.4, 1.17, 0.36], [0.4, 1.17, 0.36], [0.4, 1.36, 0], [-0.4, 1.36, 0], WARE.clay).facet([0.4, 1.17, -0.36], [-0.4, 1.17, -0.36], [-0.4, 1.36, 0], [0.4, 1.36, 0], WARE.clay);
  for (const x of [-0.4, 0.4]) mold.facet([x, 1.17, 0.36], [x, 1.17, -0.36], [x, 1.36, 0], [x, 1.36, 0], WARE.clay);
  return mold;
}

/** The owner of the quay. */
export function cat(): Mold {
  const mold = new Mold();
  blob(mold, [0, 0.13, -0.04], [0.085, 0.14, 0.12], WARE.fur, 0, 9, 6);
  blob(mold, [0, 0.2, 0.04], [0.06, 0.12, 0.06], WARE.fur, 0, 8, 5);
  blob(mold, [0, 0.36, 0.07], [0.066, 0.058, 0.062], WARE.fur, 0, 9, 6);
  blob(mold, [0, 0.34, 0.125], [0.026, 0.02, 0.02], WARE.fur, 0, 6, 4);
  for (const side of [-1, 1]) {
    mold.facet([side * 0.066, 0.385, 0.075], [side * 0.018, 0.405, 0.085], [side * 0.05, 0.465, 0.07], [side * 0.05, 0.465, 0.07], WARE.fur);
    bar(mold, [side * 0.035, 0.18, 0.09], [side * 0.036, 0, 0.1], 0.021, WARE.fur, 5);
  }
  rod(mold, [[0.03, 0.03, -0.13], [0.13, 0.025, -0.13], [0.19, 0.025, -0.04], [0.17, 0.03, 0.06]], 0.018, WARE.fur, 5);
  return mold;
}
