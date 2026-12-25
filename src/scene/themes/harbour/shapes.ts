import { Mold } from './mold.ts';

/** What small things are made of. The numbers travel to the shader of `props.ts` with every vertex. */
export const STUFF = { paint: 0, stone: 1, metal: 2, wood: 3, leaf: 4, lamp: 5, glow: 6, dark: 7, cloth: 8, signal: 9, clay: 10 } as const;
type Point = readonly [number, number, number];

/** A round piece between two heights: posts, barrels, pots, lamps, towers. */
export function turned(mold: Mold, [x, z]: readonly [number, number], profile: readonly (readonly [y: number, radius: number])[], part: number, sides = 10): Mold {
  return mold.skin(
    profile.map(([y, r]) => Array.from({ length: sides + 1 }, (_, i): Point => {
      const angle = (-i / sides) * 2 * Math.PI;
      return [x + Math.sin(angle) * r, y, z + Math.cos(angle) * r];
    })),
    part,
  );
}

/** A straight round bar from one point to another. */
export function bar(mold: Mold, a: Point, b: Point, r: number, part: number, sides = 5): Mold {
  const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const length = Math.hypot(...along) || 1;
  const [dx, dy, dz] = [along[0] / length, along[1] / length, along[2] / length];
  const upright = Math.abs(dy) > 0.95;
  const [ux, uy, uz] = upright ? [1, 0, 0] : [dz / Math.hypot(dx, dz), 0, -dx / Math.hypot(dx, dz)];
  const [vx, vy, vz] = [dy * uz - dz * uy, dz * ux - dx * uz, dx * uy - dy * ux];
  const ring = (c: Point): Point[] => Array.from({ length: sides + 1 }, (_, i) => {
    const angle = (-i / sides) * 2 * Math.PI;
    const [p, q] = [Math.cos(angle) * r, Math.sin(angle) * r];
    return [c[0] + ux * p + vx * q, c[1] + uy * p + vy * q, c[2] + uz * p + vz * q];
  });
  return mold.skin([ring(a), ring(b)], part);
}

/** A hoop lying in the plane that faces +z. */
function hoop(mold: Mold, [x, y, z]: Point, radius: number, r: number, part: number, steps = 14): Mold {
  const at = (i: number): Point => [x + Math.cos((i / steps) * 2 * Math.PI) * radius, y + Math.sin((i / steps) * 2 * Math.PI) * radius, z];
  for (let i = 0; i < steps; i++) bar(mold, at(i), at(i + 1), r, part);
  return mold;
}

/**
 * A crown of leaves: small cards on uneven boughs around a forked trunk. The normals point away from the middle of the crown, so
 * light falls on it as on one soft body.
 */
export function tree(leaves: number): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 0.17], [0.4, 0.11], [1.7, 0.085], [2.5, 0.06]], STUFF.wood, 7);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    bar(mold, [0, 1.7 + i * 0.16, 0], [Math.cos(a) * 0.95, 2.9 + i * 0.22, Math.sin(a) * 0.95], 0.035, STUFF.wood, 4);
  }
  // Even spread without a random source: the golden angle around, a low-discrepancy step inwards.
  for (let i = 0; i < leaves; i++) {
    const t = (i + 0.5) / leaves;
    const [polar, around] = [Math.acos(1 - 2 * t), i * 2.399963];
    const inward = 0.6 + 0.4 * ((i * 0.754878) % 1) ** 0.4;
    const lobe = 1 + 0.2 * Math.sin(around * 3 + polar * 4) + 0.1 * Math.sin(polar * 9);
    const n: Point = [Math.sin(polar) * Math.cos(around), Math.cos(polar), Math.sin(polar) * Math.sin(around)];
    const r = 1.45 * inward * lobe;
    const c: Point = [n[0] * r, 3.55 + n[1] * r * 1.12, n[2] * r];
    const [spin, tilt] = [i * 1.7, i * 0.9];
    const size = 0.17 + 0.09 * ((i * 0.569840) % 1);
    const u: Point = [Math.cos(spin) * size, Math.sin(tilt) * size * 0.7, Math.sin(spin) * size];
    const v: Point = [-Math.sin(spin) * size * 0.7, Math.cos(tilt) * size, Math.cos(spin) * size * 0.7];
    // A leaf spray is a rhombus: no corner of it reads as a square card.
    mold.quad(
      [c[0] - u[0], c[1] - u[1], c[2] - u[2]], [c[0] - v[0] * 0.8, c[1] - v[1] * 0.8, c[2] - v[2] * 0.8],
      [c[0] + u[0], c[1] + u[1], c[2] + u[2]], [c[0] + v[0] * 0.8, c[1] + v[1] * 0.8, c[2] + v[2] * 0.8], n, STUFF.leaf,
    );
  }
  return mold;
}

/** A cast-iron post with a glass lantern. */
export function lampPost(height: number): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 0.2], [0.12, 0.2], [0.18, 0.13], [0.62, 0.11], [0.7, 0.14], [0.78, 0.065], [height - 0.5, 0.045], [height - 0.42, 0.08], [height - 0.34, 0.045], [height - 0.2, 0.05]], STUFF.metal);
  bar(mold, [-0.42, height - 0.62, 0], [0.42, height - 0.62, 0], 0.022, STUFF.metal);
  turned(mold, [0, 0], [[height - 0.2, 0.1], [height - 0.16, 0.13], [height + 0.16, 0.19]], STUFF.lamp, 6);
  turned(mold, [0, 0], [[height + 0.15, 0.24], [height + 0.2, 0.22], [height + 0.34, 0.07], [height + 0.36, 0.04], [height + 0.46, 0.02]], STUFF.metal, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI;
    bar(mold, [Math.sin(a) * 0.135, height - 0.17, Math.cos(a) * 0.135], [Math.sin(a) * 0.195, height + 0.17, Math.cos(a) * 0.195], 0.012, STUFF.metal, 3);
  }
  return mold;
}

export function bollard(): Mold {
  const mold = turned(new Mold(), [0, 0], [[0, 0.24], [0.06, 0.24], [0.09, 0.16], [0.38, 0.13], [0.44, 0.24], [0.54, 0.25], [0.6, 0.17], [0.61, 0.01]], STUFF.metal, 11);
  // Three turns of rope.
  for (const y of [0.15, 0.21, 0.27]) turned(mold, [0, 0], [[y - 0.03, 0.155], [y, 0.19], [y + 0.03, 0.155]], STUFF.cloth, 11);
  return mold;
}

export function bench(): Mold {
  const mold = new Mold();
  for (const x of [-0.8, 0.8]) {
    mold.box([x - 0.03, x + 0.03], [0, 0.44], [-0.22, 0.22], STUFF.metal);
    bar(mold, [x, 0.44, -0.2], [x, 0.92, -0.32], 0.028, STUFF.metal);
  }
  for (let i = 0; i < 4; i++) mold.box([-0.98, 0.98], [0.44, 0.48], [-0.2 + i * 0.11, -0.115 + i * 0.11], STUFF.wood);
  for (let i = 0; i < 3; i++) mold.box([-0.98, 0.98], [0.56 + i * 0.13, 0.65 + i * 0.13], [-0.27 - i * 0.03, -0.24 - i * 0.03], STUFF.wood);
  return mold;
}

/** Cargo that waits for the morning: two crates, a barrel and a coil of rope. */
export function cargo(): Mold {
  const mold = new Mold();
  const crate = (x: number, y: number, z: number, s: number) => {
    mold.box([x - s, x + s], [y, y + 2 * s], [z - s, z + s], STUFF.wood);
    for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const [cx, cz] = [x + px * s, z + pz * s];
      mold.box([cx - 0.045, cx + 0.045], [y, y + 2 * s + 0.02], [cz - 0.045, cz + 0.045], STUFF.dark);
    }
    for (const at of [y, y + 2 * s - 0.09]) mold.box([x - s - 0.03, x + s + 0.03], [at, at + 0.1], [z - s - 0.03, z + s + 0.03], STUFF.wood);
  };
  crate(-0.55, 0, 0, 0.42);
  crate(-0.48, 0.86, 0.04, 0.3);
  turned(mold, [0.42, 0.12], [[0, 0.24], [0.16, 0.29], [0.42, 0.315], [0.68, 0.29], [0.84, 0.24], [0.83, 0.01]], STUFF.wood, 12);
  for (const y of [0.17, 0.66]) turned(mold, [0.42, 0.12], [[y - 0.03, 0.297], [y, 0.31], [y + 0.03, 0.3]], STUFF.metal, 12);
  for (const [y, r] of [[0.05, 0.3], [0.13, 0.27], [0.2, 0.23]] as const) turned(mold, [0.35, 0.86], [[y - 0.045, r - 0.09], [y - 0.02, r], [y + 0.02, r], [y + 0.045, r - 0.09]], STUFF.cloth, 12);
  return mold;
}

/** A round table, two chairs and a candle. */
export function cafe(): Mold {
  const mold = new Mold();
  turned(mold, [0, 0], [[0, 0.22], [0.03, 0.2], [0.05, 0.03], [0.7, 0.03], [0.71, 0.36], [0.74, 0.36], [0.745, 0.01]], STUFF.metal, 14);
  turned(mold, [0.06, 0.05], [[0.745, 0.05], [0.86, 0.06]], STUFF.glow, 8);
  for (const side of [-1, 1]) {
    const x = side * 0.66;
    for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]] as const) bar(mold, [x + dx, 0, dz], [x + dx * 0.9, 0.45, dz * 0.9], 0.016, STUFF.metal, 4);
    mold.box([x - 0.2, x + 0.2], [0.45, 0.48], [-0.2, 0.2], STUFF.wood);
    for (const dz of [-0.17, 0.17]) bar(mold, [x + side * 0.18, 0.46, dz], [x + side * 0.24, 0.88, dz], 0.015, STUFF.metal, 4);
    mold.box([x + side * 0.225 - 0.012, x + side * 0.225 + 0.012], [0.7, 0.87], [-0.19, 0.19], STUFF.wood);
  }
  return mold;
}

/** A trough of clipped green beside a door. */
export function planter(): Mold {
  const mold = new Mold().box([-0.52, 0.52], [0, 0.46], [-0.19, 0.19], STUFF.wood, STUFF.dark);
  for (let i = 0; i < 110; i++) {
    const [u, v, w] = [(i * 0.754878) % 1, (i * 0.56984) % 1, (i * 0.430159) % 1];
    const c: Point = [(u - 0.5) * 0.98, 0.47 + v * 0.4 * (1 - 0.6 * Math.abs(u - 0.5)), (w - 0.5) * 0.4];
    const [a, s] = [i * 2.4, 0.075];
    mold.quad(
      [c[0] - Math.cos(a) * s, c[1] - s * 0.4, c[2] - Math.sin(a) * s], [c[0], c[1] - s, c[2]], [c[0] + Math.cos(a) * s, c[1] + s * 0.4, c[2] + Math.sin(a) * s], [c[0], c[1] + s, c[2]],
      [(u - 0.5) * 0.8, 0.8, (w - 0.5) * 1.6], STUFF.leaf,
    );
  }
  return mold;
}

export function bicycle(): Mold {
  const mold = new Mold();
  for (const x of [-0.52, 0.52]) {
    hoop(mold, [x, 0.34, 0], 0.32, 0.018, STUFF.dark, 16);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      bar(mold, [x - Math.cos(a) * 0.31, 0.34 - Math.sin(a) * 0.31, 0], [x + Math.cos(a) * 0.31, 0.34 + Math.sin(a) * 0.31, 0], 0.004, STUFF.metal, 3);
    }
  }
  const [rear, crank, saddle, head]: Point[] = [[-0.52, 0.34, 0], [-0.08, 0.3, 0], [-0.2, 0.8, 0], [0.36, 0.78, 0]];
  if (rear && crank && saddle && head) {
    for (const [a, b] of [[rear, crank], [crank, saddle], [rear, saddle], [saddle, head], [crank, head]] as const) bar(mold, a, b, 0.017, STUFF.signal);
    bar(mold, head, [0.52, 0.34, 0], 0.016, STUFF.signal);
    bar(mold, head, [0.33, 0.98, 0], 0.014, STUFF.metal);
  }
  bar(mold, [0.33, 0.98, -0.26], [0.33, 0.98, 0.26], 0.014, STUFF.metal);
  mold.box([-0.33, -0.08], [0.86, 0.91], [-0.07, 0.07], STUFF.dark);
  bar(mold, [-0.2, 0.8, 0], [-0.21, 0.87, 0], 0.014, STUFF.metal);
  return mold;
}

/** A red ring on either side of a white board, for whoever falls in. */
export function lifebuoy(): Mold {
  const mold = new Mold();
  bar(mold, [0, 0, 0], [0, 1.75, 0], 0.045, STUFF.metal, 6);
  mold.box([-0.4, 0.4], [0.9, 1.75], [0.05, 0.08], STUFF.paint);
  for (const z of [0.13, 0]) hoop(mold, [0, 1.32, z], 0.27, 0.06, STUFF.signal, 16);
  return mold;
}

/** An iron ladder down the quay wall, with a handrail that bends over the edge. The wall is at z = 0. */
export function ladder(down: number): Mold {
  const mold = new Mold();
  for (const x of [-0.24, 0.24]) {
    bar(mold, [x, -down, 0.12], [x, 0.75, 0.12], 0.022, STUFF.metal);
    bar(mold, [x, 0.75, 0.12], [x, 0.75, -0.42], 0.022, STUFF.metal);
    bar(mold, [x, 0.75, -0.42], [x, 0, -0.42], 0.022, STUFF.metal);
  }
  for (let y = -down + 0.2; y < 0; y += 0.29) bar(mold, [-0.24, y, 0.12], [0.24, y, 0.12], 0.016, STUFF.metal, 4);
  return mold;
}

/** An old tyre on a chain against the wall. */
export function fender(): Mold {
  const mold = hoop(new Mold(), [0, -0.72, 0.13], 0.3, 0.115, STUFF.dark, 14);
  bar(mold, [0, -0.32, 0.12], [0, -0.02, 0.04], 0.014, STUFF.metal, 4);
  return mold;
}

/** A striped awning over a shop window; the wall is at z = 0. */
export function awning(): Mold {
  const mold = new Mold();
  const [n, w] = [10, 1.05];
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w + (2 * w * i) / n, -w + (2 * w * (i + 1)) / n];
    const part = i % 2 ? STUFF.cloth : STUFF.signal;
    mold.quad([a, 0.55, 0], [b, 0.55, 0], [b, 0, 1.0], [a, 0, 1.0], [0, 0.87, 0.48], part);
    mold.quad([a, 0, 1.0], [b, 0, 1.0], [b, -0.2, 1.0], [a, -0.2, 1.0], [0, 0, 1], part);
  }
  for (const x of [-w, w]) bar(mold, [x, -0.02, 0.98], [x, -0.02, 0], 0.014, STUFF.metal, 4);
  return mold;
}

/** A wrought-iron balcony with plants and a light over its door. The wall is at z = 0. */
export function balcony(): Mold {
  const mold = new Mold();
  mold.box([-0.98, 0.98], [-0.12, 0], [0, 0.95], STUFF.stone);
  mold.soffit([-0.98, 0.98], -0.12, [0, 0.95], STUFF.stone);
  const rail: Point[] = [[-0.94, 1.02, 0], [-0.94, 1.02, 0.9], [0.94, 1.02, 0.9], [0.94, 1.02, 0]];
  rail.forEach((p, i) => {
    const q = rail[i + 1];
    if (!q) return;
    bar(mold, p, q, 0.024, STUFF.metal);
    const count = i === 1 ? 14 : 7;
    for (let k = 0; k <= count; k++) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * k) / count, p[2] + ((q[2] - p[2]) * k) / count];
      bar(mold, [x, 0, z], [x, 1.02, z], 0.009, STUFF.metal, 3);
    }
  });
  mold.box([-0.7, 0.1], [0.62, 0.84], [0.9, 1.1], STUFF.clay, STUFF.dark);
  for (let i = 0; i < 60; i++) {
    const [u, v, w] = [(i * 0.754878) % 1, (i * 0.56984) % 1, (i * 0.430159) % 1];
    const c: Point = [-0.7 + u * 0.8, 0.7 + v * 0.42, 0.92 + w * 0.22];
    const [a, s] = [i * 2.4, 0.07];
    mold.quad([c[0] - Math.cos(a) * s, c[1], c[2] - Math.sin(a) * s], [c[0], c[1] - s, c[2]], [c[0] + Math.cos(a) * s, c[1], c[2] + Math.sin(a) * s], [c[0], c[1] + s, c[2]], [0, 0.6, 0.8], STUFF.leaf);
  }
  return mold;
}

/** Everything a roof collects: chimneys, a tank, a hatch of glass, a mast. */
export function chimneys(): Mold {
  const mold = new Mold().box([-0.75, 0.75], [0, 1.35], [-0.32, 0.32], STUFF.clay).box([-0.82, 0.82], [1.35, 1.47], [-0.39, 0.39], STUFF.stone);
  for (const x of [-0.5, 0, 0.5]) turned(mold, [x, 0], [[1.47, 0.15], [1.56, 0.13], [1.86, 0.12], [1.9, 0.16], [1.96, 0.16]], STUFF.clay, 9);
  return mold;
}

export function tank(): Mold {
  const mold = new Mold();
  for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [0.65, 0.65], [-0.65, 0.65]] as const) bar(mold, [x, 0, z], [x * 0.85, 1.5, z * 0.85], 0.05, STUFF.metal, 4);
  bar(mold, [-0.62, 0.3, 0.65], [0.55, 1.4, 0.55], 0.025, STUFF.metal, 4);
  bar(mold, [0.65, 0.3, 0.62], [0.55, 1.4, -0.55], 0.025, STUFF.metal, 4);
  turned(mold, [0, 0], [[1.5, 0.01], [1.5, 0.95], [2.9, 0.92], [2.92, 1], [3.55, 0.05], [3.6, 0.01]], STUFF.wood, 14);
  for (const y of [1.7, 2.2, 2.7]) turned(mold, [0, 0], [[y - 0.03, 0.95], [y, 0.975], [y + 0.03, 0.95]], STUFF.metal, 14);
  return mold;
}

export function skylight(): Mold {
  const mold = new Mold().box([-1, 1], [0, 0.3], [-0.6, 0.6], STUFF.metal);
  mold.quad([-0.95, 0.3, 0.55], [0.95, 0.3, 0.55], [0.95, 0.75, 0], [-0.95, 0.75, 0], [0, 0.77, 0.63], STUFF.glow);
  mold.quad([0.95, 0.3, -0.55], [-0.95, 0.3, -0.55], [-0.95, 0.75, 0], [0.95, 0.75, 0], [0, 0.77, -0.63], STUFF.glow);
  for (let i = 0; i <= 4; i++) {
    const x = -0.95 + i * 0.475;
    bar(mold, [x, 0.3, 0.56], [x, 0.76, 0], 0.022, STUFF.metal, 4);
    bar(mold, [x, 0.3, -0.56], [x, 0.76, 0], 0.022, STUFF.metal, 4);
  }
  return mold;
}

export function mast(): Mold {
  const mold = new Mold();
  bar(mold, [0, 0, 0], [0, 4.6, 0], 0.035, STUFF.metal);
  for (const [y, w] of [[2.6, 0.7], [3.1, 0.55], [3.5, 0.42], [3.85, 0.32]] as const) bar(mold, [-w, y, 0], [w, y, 0], 0.014, STUFF.metal, 4);
  bar(mold, [0, 1.8, 0], [0.7, 0, 0.5], 0.008, STUFF.metal, 3);
  bar(mold, [0, 1.8, 0], [-0.7, 0, 0.5], 0.008, STUFF.metal, 3);
  return mold;
}

/** Ducts and a fan. */
export function vent(): Mold {
  const mold = new Mold().box([-0.7, 0.7], [0.12, 0.95], [-0.5, 0.5], STUFF.metal).box([0.7, 1.7], [0.3, 0.7], [-0.2, 0.2], STUFF.metal);
  for (const y of [0.3, 0.45, 0.6, 0.75]) mold.box([-0.6, 0.6], [y, y + 0.05], [0.5, 0.54], STUFF.dark);
  turned(mold, [0, 0], [[0.95, 0.36], [1.05, 0.36], [1.05, 0.3], [1, 0.02]], STUFF.dark, 12);
  return mold;
}

/** A lantern beside a door. The wall is at z = 0. */
export function wallLamp(): Mold {
  const mold = new Mold();
  bar(mold, [0, 0.16, 0], [0, 0.2, 0.26], 0.014, STUFF.metal, 4);
  turned(mold, [0, 0.26], [[-0.14, 0.05], [0.08, 0.08]], STUFF.lamp, 6);
  turned(mold, [0, 0.26], [[0.08, 0.12], [0.17, 0.03], [0.2, 0.01]], STUFF.metal, 6);
  return mold;
}

/** A buoy that marks the way in: a red can with a cage and a light. */
export function buoy(): Mold {
  const mold = turned(new Mold(), [0, 0], [[-0.5, 0.3], [-0.2, 0.75], [0.35, 0.78], [0.5, 0.6], [0.52, 0.2]], STUFF.signal, 14);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 2 * Math.PI + 0.4;
    bar(mold, [Math.sin(a) * 0.45, 0.45, Math.cos(a) * 0.45], [Math.sin(a) * 0.14, 2.2, Math.cos(a) * 0.14], 0.03, STUFF.signal, 4);
  }
  for (const [y, r] of [[1.0, 0.36], [1.6, 0.25]] as const) turned(mold, [0, 0], [[y - 0.02, r], [y + 0.02, r]], STUFF.signal, 8);
  turned(mold, [0, 0], [[2.18, 0.16], [2.24, 0.12], [2.48, 0.12]], STUFF.lamp, 8);
  turned(mold, [0, 0], [[2.48, 0.15], [2.56, 0.02]], STUFF.metal, 8);
  return mold;
}

/** A moored cutter with a cabin, a lit window and its mast laid bare. */
export function cutter(): Mold {
  const mold = new Mold();
  const [stations, rows] = [16, 6];
  const at = (t: number, v: number, side: number): Point => {
    const bow = Math.max(0, (t - 0.42) / 0.58);
    const beam = 1.35 * (0.82 + 0.18 * Math.min(1, t / 0.35)) * (1 - bow ** 2.1);
    const sheer = 0.8 + 0.12 * (1 - t) ** 2 + 0.42 * bow ** 1.7;
    return [side * beam * (1 - (1 - v) ** 2.2) ** 0.75, -0.45 + (sheer + 0.45) * v, -3.3 + 7.1 * t + bow ** 4 * v * 0.4];
  };
  for (const side of [1, -1]) {
    for (const [from, to, part] of [[0, 0.5, STUFF.signal], [0.5, 0.9, STUFF.paint], [0.9, 1, STUFF.wood]] as const) {
      mold.skin(Array.from({ length: stations + 1 }, (_, i) => {
        const row = Array.from({ length: rows + 1 }, (_, j) => at(i / stations, from + ((to - from) * j) / rows, side));
        return side > 0 ? row.reverse() : row;
      }), part);
    }
  }
  mold.skin(Array.from({ length: stations + 1 }, (_, i) => [at(i / stations, 0.96, 1), at(i / stations, 0.96, -1)]), STUFF.wood);
  mold.skin([[at(0, 1, -1), at(0, 1, 1)], [at(0, 0.2, -1), at(0, 0.2, 1)]], STUFF.paint);
  mold.box([-0.82, 0.82], [0.7, 1.28], [-1.5, 1.5], STUFF.wood).box([-0.76, 0.76], [1.28, 1.82], [-1.42, 1.35], STUFF.glow);
  for (const x of [-0.78, 0.78]) for (const z of [-1.44, -0.72, 0, 0.72, 1.36]) mold.box([x - 0.04, x + 0.04], [1.28, 1.82], [z - 0.05, z + 0.05], STUFF.wood);
  for (const x of [-0.26, 0.26]) mold.box([x - 0.04, x + 0.04], [1.28, 1.82], [1.32, 1.4], STUFF.wood);
  mold.box([-0.96, 0.96], [1.82, 1.92], [-1.65, 1.62], STUFF.paint);
  bar(mold, [0, 1.9, 0.2], [0, 6.4, 0.1], 0.05, STUFF.wood, 7);
  bar(mold, [0, 2.55, 0.15], [0, 2.4, -2.9], 0.04, STUFF.wood, 6);
  for (let i = 0; i < 6; i++) bar(mold, [0, 2.66 - i * 0.025, 0.1 - i * 0.5], [0, 2.64 - i * 0.025, -0.4 - i * 0.5], 0.11 - i * 0.008, STUFF.cloth, 7);
  for (const p of [[1.1, 0.95, -0.3], [-1.1, 0.95, -0.3], [0, 1.3, 3.75], [0, 0.95, -3.2]] as const) bar(mold, [0, 6.2, 0.1], p, 0.008, STUFF.metal, 3);
  for (const side of [-1, 1]) for (const z of [-1.8, -0.2, 1.3]) turned(mold, [side * 1.42, z], [[0.1, 0.03], [0.18, 0.12], [0.55, 0.12], [0.63, 0.03]], STUFF.paint, 7);
  return mold;
}

/** The harbour light: a banded tower on wave-worn rock, with a gallery and a keeper's window. */
export function lighthouse(): Mold {
  const mold = new Mold();
  // Rock: an uneven mound.
  const rock = Array.from({ length: 7 }, (_, j) => Array.from({ length: 23 }, (_, i): Point => {
    const [a, v] = [(-(i % 22) / 22) * 2 * Math.PI, j / 6];
    const r = (8.2 - 5.1 * v ** 1.4) * (1 + 0.13 * Math.sin(a * 3 + j * 1.3) + 0.08 * Math.sin(a * 7 - j * 2.1));
    return [Math.sin(a) * r, -2.4 + 4.2 * v ** 0.72 + 0.35 * Math.sin(a * 5 + j * 2.7) * (1 - v), Math.cos(a) * r * 0.86];
  }));
  mold.skin(rock, STUFF.stone);
  turned(mold, [0, 0], [[1.4, 3], [2.1, 2.9], [2.1, 2.42]], STUFF.stone, 18);
  const width = (y: number) => 2.4 - ((y - 2.1) / 15.6) * 0.95;
  for (let i = 0; i < 5; i++) {
    const [y0, y1] = [2.1 + i * 3.12, 2.1 + (i + 1) * 3.12];
    turned(mold, [0, 0], [[y0, width(y0)], [y1, width(y1)]], i % 2 ? STUFF.signal : STUFF.paint, 20);
  }
  for (const [y, a] of [[5.6, 0.3], [9.4, 0.3], [13, 0.3]] as const) {
    const r = width(y) + 0.02;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const p = (dx: number, dy: number): Point => [s * r + c * dx, y + dy, c * r - s * dx];
    mold.quad(p(-0.26, -0.5), p(0.26, -0.5), p(0.26, 0.5), p(-0.26, 0.5), [s, 0, c], STUFF.glow);
  }
  turned(mold, [0, 0], [[17.7, 1.45], [17.75, 2.25], [17.95, 2.25], [17.95, 1.1]], STUFF.metal, 20);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * Math.PI;
    const b = ((i + 1) / 16) * 2 * Math.PI;
    const at = (angle: number, y: number): Point => [Math.sin(angle) * 2.15, y, Math.cos(angle) * 2.15];
    bar(mold, at(a, 17.95), at(a, 18.95), 0.025, STUFF.metal, 4);
    for (const y of [18.45, 18.95]) bar(mold, at(a, y), at(b, y), 0.022, STUFF.metal, 4);
  }
  turned(mold, [0, 0], [[17.95, 1.05], [18.35, 1.05]], STUFF.paint, 14);
  turned(mold, [0, 0], [[18.35, 0.98], [20.3, 0.98]], STUFF.lamp, 14);
  turned(mold, [0, 0], [[20.25, 1.35], [20.45, 1.3], [21.2, 0.7], [21.6, 0.18], [21.8, 0.2], [22, 0.05]], STUFF.signal, 14);
  bar(mold, [0, 22, 0], [0, 23, 0], 0.03, STUFF.metal);
  return mold;
}
