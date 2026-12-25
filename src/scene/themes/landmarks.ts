import type { Character, CityLayout } from '../../domain/types.ts';
import { QUAY_Y } from '../../layout/metrics.ts';
import { Mold } from './harbour/mold.ts';
import type { Placement } from './harbour/props.ts';
import { bar, STUFF, turned } from './harbour/shapes.ts';

/** What stands on the square of a district, so that one knows from afar which district it is. It stands for no file. */
type Point = readonly [x: number, y: number, z: number];
const TURN = 2 * Math.PI;

/** Height of a square, and of the round step in its middle. */
const FLOOR: Readonly<Record<Character, number>> = { market: 0.23, town: 0.23, gardens: 0.09, shipyard: 0.09, docks: 0.09, village: 0.09 };

export const landmarkPlaces = (layout: CityLayout, kind: Character): Placement[] =>
  layout.landmarks.filter((landmark) => landmark.kind === kind).map(({ x, z, island }) => ({ x, z, y: QUAY_Y + FLOOR[layout.islands[island]?.character ?? kind], tint: ((layout.islands[island]?.tone ?? 0) * 0.37 + 0.12) % 1 }));

/** Bars through a row of points. */
function rod(mold: Mold, points: readonly Point[], r: number, part: number, sides = 5): void {
  points.forEach((point, i) => {
    const next = points[i + 1];
    if (next) bar(mold, point, next, r, part, sides);
  });
}

/** A square block whose top may be narrower than its foot. */
function shaft(mold: Mold, [y0, y1]: readonly [number, number], half0: number, half1: number, part: number, [cx, cz]: readonly [number, number] = [0, 0]): void {
  const ring = (y: number, h: number): Point[] => [[cx - h, y, cz + h], [cx + h, y, cz + h], [cx + h, y, cz - h], [cx - h, y, cz - h]];
  const [low, high] = [ring(y0, half0), ring(y1, half1)];
  for (let i = 0; i < 4; i++) {
    const [a, b, c, d] = [low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]];
    if (a && b && c && d) mold.facet(a, b, c, d, part);
  }
  const [a, b, c, d] = high;
  if (a && b && c && d && half1 > 0.02) mold.quad(a, b, c, d, [0, 1, 0], part);
}

/** An obelisk on a stepped foot, with four bowls that catch the water. */
function obelisk(): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 3.3], [0.32, 3.3], [0.32, 2.9], [0.64, 2.9], [0.64, 2.5], [0.96, 2.5], [0.96, 0.4]], STUFF.stone, 24);
  shaft(mold, [0.96, 1.5], 1.5, 1.36, STUFF.stone);
  shaft(mold, [1.5, 4.3], 1.14, 1.08, STUFF.paint);
  shaft(mold, [4.3, 4.62], 1.32, 1.4, STUFF.stone);
  shaft(mold, [4.62, 5.1], 1.12, 0.94, STUFF.stone);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) turned(mold, [x * 0.62, z * 0.62], [[5.1, 0.02], [5.18, 0.2], [5.36, 0.24], [5.5, 0.12]], STUFF.metal, 8);
  shaft(mold, [5.5, 19.4], 0.8, 0.46, STUFF.stone);
  shaft(mold, [19.4, 20.5], 0.46, 0.01, STUFF.metal);
  bar(mold, [0, 20.4, 0], [0, 21.4, 0], 0.035, STUFF.metal, 5);
  turned(mold, [0, 0], [[21.2, 0.02], [21.32, 0.17], [21.5, 0.22], [21.68, 0.17], [21.8, 0.02]], STUFF.metal, 10);
  for (let i = 0; i < 4; i++) {
    const [s, c] = [Math.sin((i / 4) * TURN), Math.cos((i / 4) * TURN)];
    turned(mold, [s * 1.62, c * 1.62], [[1.3, 0.12], [1.5, 0.22], [1.72, 0.5], [1.86, 0.56], [1.86, 0.48], [1.74, 0.3]], STUFF.stone, 12);
    bar(mold, [s * 1.08, 2.6, c * 1.08], [s * 1.4, 2.5, c * 1.4], 0.06, STUFF.metal, 6);
  }
  return mold;
}

/** Eight iron posts and a roof like a bell: on Sundays a band plays here. */
function bandstand(): Mold {
  const mold = new Mold();
  const at = (i: number, r: number, y: number): Point => [Math.sin((i / 8) * TURN) * r, y, Math.cos((i / 8) * TURN) * r];
  turned(mold, [0, 0], [[0, 4.1], [0.2, 4.1], [0.2, 3.8], [0.4, 3.8], [0.4, 3.5], [0.95, 3.45], [1.02, 3.6], [1.1, 3.6], [1.1, 0.01]], STUFF.stone, 32);
  for (let i = 0; i < 8; i++) {
    const [x, , z] = at(i, 3.2, 0);
    turned(mold, [x, z], [[1.1, 0.16], [1.3, 0.13], [1.5, 0.07], [4.1, 0.06], [4.25, 0.12], [4.4, 0.14]], STUFF.metal, 8);
    // Two bows under the roof between neighbours, and a railing with one side open.
    const [a, b] = [at(i, 3.2, 4.3), at(i + 1, 3.2, 4.3)];
    rod(mold, Array.from({ length: 7 }, (_, k): Point => { const t = k / 6; return [a[0] + (b[0] - a[0]) * t, 3.75 + Math.sin(Math.PI * t) * 0.52, a[2] + (b[2] - a[2]) * t]; }), 0.03, STUFF.metal, 4);
    bar(mold, a, b, 0.06, STUFF.metal, 4);
    if (i === 7) continue;
    for (const y of [1.3, 1.95]) bar(mold, at(i, 3.2, y), at(i + 1, 3.2, y), 0.03, STUFF.metal, 4);
    for (let k = 1; k < 7; k++) {
      const t = k / 7;
      const [p, q] = [at(i, 3.2, 1.3), at(i + 1, 3.2, 1.95)];
      const [x0, z0] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t];
      bar(mold, [x0, 1.3, z0], [x0, 1.95, z0], 0.014, STUFF.metal, 3);
    }
  }
  const bell = (from: number, to: number): [number, number][] => Array.from({ length: 6 }, (_, k): [number, number] => {
    const t = from + ((to - from) * k) / 5;
    return [4.4 + 2.5 * t, 3.75 * (1 - t) ** 1.55 + 0.32 * Math.sin(Math.PI * t) + 0.1];
  });
  turned(mold, [0, 0], [[4.28, 3.2], [4.32, 3.85]], STUFF.wood, 32);
  turned(mold, [0, 0], bell(0, 0.5), STUFF.signal, 32);
  turned(mold, [0, 0], bell(0.5, 1), STUFF.signal, 32);
  turned(mold, [0, 0], [[6.85, 0.3], [7.4, 0.34], [7.6, 0.44], [8.1, 0.2], [8.3, 0.05], [8.9, 0.02]], STUFF.metal, 12);
  turned(mold, [0, 0], [[3.5, 0.02], [3.55, 0.2], [3.8, 0.24], [3.95, 0.1]], STUFF.lamp, 10);
  bar(mold, [0, 3.95, 0], [0, 4.6, 0], 0.02, STUFF.metal, 4);
  return mold;
}

/** A pavilion in the water of the garden: four pointed arches under a red dome, as Norman kings had them built, and a way over to it. */
function pavilion(): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 4.9], [0.62, 4.8], [0.7, 4.9], [0.8, 4.9], [0.8, 0.01]], STUFF.stone, 8);
  const [half, thick, open] = [2.9, 0.62, 1.55];
  const [foot, spring, head] = [0.8, 3.4, 7];
  // Half of a pointed arch: a circle around a point beyond the axis.
  const reach = open * 1.45;
  const arch = (k: number): readonly [number, number] => {
    const angle = Math.acos((reach - open) / reach) * (k / 7);
    return [Math.cos(angle) * reach - (reach - open), spring + Math.sin(angle) * reach];
  };
  for (let side = 0; side < 4; side++) {
    const [s, c] = [Math.sin((side / 4) * TURN), Math.cos((side / 4) * TURN)];
    const at = (x: number, y: number, out: number): Point => [x * c + out * s, y, -x * s + out * c];
    for (const m of [-1, 1]) {
      for (const [out, facing] of [[half, 1], [half - thick, -1]] as const) {
        const face = (points: readonly Point[]) => {
          const [p, q, r, t] = m * facing > 0 ? points : [...points].reverse();
          if (p && q && r && t) mold.quad(p, q, r, t, [s * facing, 0, c * facing], STUFF.stone);
        };
        face([at(m * open, foot, out), at(m * half, foot, out), at(m * half, head, out), at(m * open, head, out)]);
        for (let k = 0; k < 7; k++) {
          const [[x0, y0], [x1, y1]] = [arch(k), arch(k + 1)];
          face([at(m * x1, y1, out), at(m * x0, y0, out), at(m * x0, head, out), at(m * x1, head, out)]);
        }
      }
      const inward: Point = [-m * c, 0, m * s];
      mold.quad(at(m * open, foot, half - thick), at(m * open, foot, half), at(m * open, spring, half), at(m * open, spring, half - thick), inward, STUFF.stone);
      for (let k = 0; k < 7; k++) {
        const [[x0, y0], [x1, y1]] = [arch(k), arch(k + 1)];
        mold.facet(at(m * x0, y0, half - thick), at(m * x0, y0, half), at(m * x1, y1, half), at(m * x1, y1, half - thick), STUFF.stone);
      }
    }
  }
  mold.box([-half - 0.12, half + 0.12], [head, head + 0.3], [-half - 0.12, half + 0.12], STUFF.stone);
  mold.soffit([-half, half], head - 0.02, [-half, half], STUFF.stone);
  turned(mold, [0, 0], [[head + 0.3, 2.45], [head + 0.85, 2.45], [head + 0.85, 2.3]], STUFF.stone, 24);
  turned(mold, [0, 0], Array.from({ length: 9 }, (_, i): [number, number] => [head + 0.85 + Math.sin((i / 8) * (Math.PI / 2)) * 2.3, Math.max(0.01, Math.cos((i / 8) * (Math.PI / 2)) * 2.3)]), STUFF.clay, 24);
  turned(mold, [0, 0], [[head + 3.1, 0.1], [head + 3.3, 0.16], [head + 3.5, 0.06], [head + 4, 0.01]], STUFF.metal, 8);
  // Steps over the water.
  mold.box([-1, 1], [0, 0.72], [4.6, 7], STUFF.stone);
  mold.box([-1, 1], [0, 0.48], [7, 8.9], STUFF.stone);
  return mold;
}

/** A crane on two legs, wide enough for a ship, and the ship under it with half of its planks. */
function gantry(): Mold {
  const mold = new Mold();
  const [wide, deep, top] = [8.2, 2.6, 15.5];
  for (const x of [-wide, wide]) {
    for (const z of [-deep, deep]) {
      bar(mold, [x, 0.5, z * 1.35], [x, top, z * 0.55], 0.27, STUFF.signal, 6);
      mold.box([x - 0.45, x + 0.45], [0, 0.7], [z * 1.35 - 0.7, z * 1.35 + 0.7], STUFF.metal);
    }
    for (const [y, half] of [[3.4, 1.22], [8.4, 0.93], [12.6, 0.71]] as const) bar(mold, [x, y, -deep * half], [x, y, deep * half], 0.14, STUFF.signal, 5);
    bar(mold, [x, 3.4, -deep * 1.22], [x, 8.4, deep * 0.93], 0.08, STUFF.signal, 4);
    bar(mold, [x, 8.4, -deep * 0.93], [x, 12.6, deep * 0.71], 0.08, STUFF.signal, 4);
  }
  // The bridge of the crane is a lattice.
  for (const z of [-1.4, 1.4]) {
    for (const y of [top, top + 1.7]) bar(mold, [-wide - 1.2, y, z], [wide + 1.2, y, z], 0.15, STUFF.signal, 5);
    for (let i = 0; i < 12; i++) {
      const [x0, x1] = [-wide - 1.2 + (i * (2 * wide + 2.4)) / 12, -wide - 1.2 + ((i + 1) * (2 * wide + 2.4)) / 12];
      bar(mold, [x0, i % 2 ? top : top + 1.7, z], [x1, i % 2 ? top + 1.7 : top, z], 0.075, STUFF.signal, 4);
    }
  }
  mold.box([2.1, 4.6], [top + 1.75, top + 3.2], [-1.2, 1.2], STUFF.paint, STUFF.metal);
  mold.box([-3.1, -1.4], [top - 2.1, top - 0.2], [-0.9, 0.9], STUFF.paint, STUFF.metal);
  mold.box([-3.13, -1.37], [top - 1.6, top - 0.8], [-0.93, 0.93], STUFF.glow);
  for (const z of [-0.18, 0.18]) bar(mold, [3.3, top, z], [3.3, 7.3, z], 0.03, STUFF.metal, 4);
  mold.box([3, 3.6], [6.6, 7.4], [-0.25, 0.25], STUFF.signal);
  hullOnStocks(mold);
  return mold;
}

/** Eleven metres of wooden hull along x. Aft it is planked, forward only the ribs stand. */
function hullOnStocks(mold: Mold): void {
  const at = (t: number, v: number, side: number): Point => {
    const beam = 1.95 * Math.sin(Math.PI * Math.min(1, 0.09 + 0.93 * t)) ** 0.62;
    return [-5.6 + 11.2 * t + (t > 0.8 ? (t - 0.8) * 3.4 * v : 0), 1.1 + 2.7 * v + 0.75 * Math.max(0, t - 0.55) ** 1.5 * v * 2, side * beam * (1 - (1 - v) ** 2.2) ** 0.75];
  };
  for (const side of [1, -1]) {
    for (let k = 0; k < 7; k++) {
      const [from, to] = [k / 7, (k + 1) / 7];
      const last = 9 - (k % 3);
      const rows = Array.from({ length: last + 1 }, (_, i): Point[] => {
        const row = [at((i / 9) * 0.58, from, side), at((i / 9) * 0.58, to, side)];
        return side > 0 ? row : row.reverse();
      });
      mold.skin(rows, k > 4 ? STUFF.signal : STUFF.wood);
    }
    for (let i = 0; i < 9; i++) rod(mold, Array.from({ length: 6 }, (_, j) => at(0.55 + i * 0.05, j / 5, side)), 0.055, STUFF.wood, 4);
    rod(mold, Array.from({ length: 12 }, (_, i) => at(i / 11, 1, side)), 0.08, STUFF.wood, 4);
    for (const x of [-3.6, -0.6, 2.6]) bar(mold, [x, 0, side * 3], [x, 2.5, side * 1.55], 0.09, STUFF.wood, 4);
  }
  rod(mold, [at(0, 0, 0), at(1, 0, 0), at(1, 1, 0)], 0.13, STUFF.wood, 5);
  for (const x of [-4.4, -1.6, 1.2, 4]) mold.box([x - 0.3, x + 0.3], [0, 1.02], [-0.9, 0.9], STUFF.wood);
}

/** A harbour crane on a portal, its arm raised over the roofs. */
function crane(): Mold {
  const mold = new Mold();
  for (const x of [-2.7, 2.7]) for (const z of [-2.7, 2.7]) {
    bar(mold, [x * 1.25, 0.6, z * 1.25], [x * 0.72, 7.4, z * 0.72], 0.28, STUFF.signal, 6);
    mold.box([x * 1.25 - 0.4, x * 1.25 + 0.4], [0, 0.8], [z * 1.25 - 0.85, z * 1.25 + 0.85], STUFF.metal);
  }
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const) {
    bar(mold, [a[0] * 2.85, 4.1, a[1] * 2.85], [b[0] * 2.85, 4.1, b[1] * 2.85], 0.14, STUFF.signal, 5);
    bar(mold, [a[0] * 2.85, 4.1, a[1] * 2.85], [b[0] * 1.95, 7.4, b[1] * 1.95], 0.09, STUFF.signal, 4);
  }
  mold.box([-2.3, 2.3], [7.3, 7.8], [-2.3, 2.3], STUFF.metal);
  turned(mold, [0, 0], [[7.8, 1.5], [8.6, 1.5]], STUFF.metal, 18);
  mold.box([-1.7, 1.7], [8.6, 12], [-3.6, 1.1], STUFF.signal, STUFF.metal);
  mold.box([-1.72, 1.72], [10.2, 11.3], [-2.2, 1.12], STUFF.glow);
  mold.box([-1.3, 1.3], [8.4, 10.4], [-4.8, -3.6], STUFF.stone);
  const [foot, tip]: readonly [Point, Point] = [[0, 10.2, 1.1], [0, 26, 9.6]];
  const arm = (t: number, x: number, up: number): Point => [x * (1 - 0.75 * t), foot[1] + (tip[1] - foot[1]) * t + up * (1 - 0.7 * t) * 0.47, foot[2] + (tip[2] - foot[2]) * t - up * (1 - 0.7 * t) * 0.88];
  const corners = [[-0.85, 0], [0.85, 0], [0.85, 1.3], [-0.85, 1.3]] as const;
  for (const [x, up] of corners) bar(mold, arm(0, x, up), arm(1, x, up), 0.1, STUFF.signal, 5);
  for (let i = 0; i < 13; i++) {
    corners.forEach(([x, up], k) => {
      const [nx, nup] = corners[(k + 1) % 4] ?? [x, up];
      bar(mold, arm(i / 13, x, up), arm((i + 1) / 13, nx, nup), 0.045, STUFF.signal, 3);
    });
  }
  rod(mold, [[0, 12, -3], [0, 16.4, -1.6], arm(0.72, 0, 1.3)], 0.06, STUFF.metal, 4);
  for (const x of [-1.2, 1.2]) bar(mold, [x, 12, -2.6], [0, 16.4, -1.6], 0.11, STUFF.signal, 5);
  bar(mold, [0, 26, 9.5], [0, 8.4, 9.5], 0.035, STUFF.metal, 4);
  turned(mold, [0, 9.5], [[7.6, 0.02], [7.75, 0.2], [8.3, 0.22], [8.45, 0.05]], STUFF.signal, 8);
  // What it has just lifted.
  mold.box([-1.1, 1.1], [5.2, 6.7], [8.7, 10.3], STUFF.wood);
  for (const [x, z] of [[-1.05, 8.75], [1.05, 8.75], [1.05, 10.25], [-1.05, 10.25]] as const) bar(mold, [x, 6.7, z], [0, 7.65, 9.5], 0.022, STUFF.cloth, 3);
  return mold;
}

/** A windmill of the salt works, with six sails of cloth. */
function windmill(): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 3.5], [0.5, 3.4], [0.5, 2.85], [5.2, 2.25], [9.1, 1.95], [9.1, 2.2], [9.35, 2.25]], STUFF.paint, 26);
  turned(mold, [0, 0], [[9.35, 2.4], [9.42, 2.42], [12.4, 0.12], [12.6, 0.02]], STUFF.clay, 26);
  bar(mold, [0, 12.4, 0], [0, 13.6, 0], 0.03, STUFF.metal, 4);
  const face = (y: number) => 2.85 - ((y - 0.5) / 8.6) * 0.9 + 0.03;
  mold.box([-0.6, 0.6], [0.5, 2.75], [face(1.6) - 0.35, face(1.6)], STUFF.signal);
  for (const y of [4.6, 7]) mold.box([-0.32, 0.32], [y, y + 0.9], [face(y) - 0.4, face(y) + 0.02], STUFF.glow);
  const [hub, out] = [9.2, 3];
  bar(mold, [0, hub, 1], [0, hub, out + 0.35], 0.15, STUFF.wood, 7);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6 + 0.04) * TURN;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const at = (r: number, across: number, z: number): Point => [s * r + c * across, hub + c * r - s * across, z];
    bar(mold, at(0, 0, out), at(4.9, 0, out), 0.06, STUFF.wood, 4);
    bar(mold, at(1, 1.05, out + 0.16), at(4.9, 1.05, out + 0.16), 0.025, STUFF.wood, 3);
    for (let k = 0; k < 6; k++) bar(mold, at(1 + k * 0.78, 0, out), at(1 + k * 0.78, 1.05, out + 0.16), 0.022, STUFF.wood, 3);
    if (i % 3 !== 2) mold.facet(at(1, 0.03, out + 0.03), at(1, 1.02, out + 0.18), at(4.85, 1.02, out + 0.18), at(4.85, 0.03, out + 0.03), STUFF.cloth);
  }
  return mold;
}

export const LANDMARK_SHAPES: Readonly<Record<Character, () => Mold>> = { market: obelisk, town: bandstand, gardens: pavilion, shipyard: gantry, docks: crane, village: windmill };
