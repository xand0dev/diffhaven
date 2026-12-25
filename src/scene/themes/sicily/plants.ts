import { BufferAttribute, BufferGeometry } from 'three';
import { createRandom, type Random } from '../../../domain/random.ts';
import { inTwig, TWIG, type Twig } from './leaves.ts';

/** What a part of a plant is made of. Numbers below `BARE` have leaves cut out of a picture, the others are solid. */
export const GREEN = {
  lemon: 0, olive: 1, pine: 2, cypress: 3, oleander: 4, palm: 5, vine: 6, balcony: 7, bloom: 8, dry: 9,
  bark: 10, stem: 11, cactus: 12, agave: 13, fruit: 14, pot: 15, glazed: 16, core: 17, petal: 18,
} as const;
export const BARE = GREEN.bark;
export type Green = (typeof GREEN)[keyof typeof GREEN];

type P = readonly [number, number, number];
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P): P => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
const UP: P = [0, 1, 0];

/** Grows one plant. Crowns are made of cards: small pictures of twigs, each lit as part of the round whole. */
export class Plant {
  readonly random: Random;
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  /** What it is, how much light gets there, and how far the wind moves it. */
  private readonly traits: number[] = [];
  private readonly corners: number[] = [];

  constructor(seed: number) {
    this.random = createRandom(seed);
  }

  /** A number around zero, no farther away than `by`. */
  shake(by: number): number {
    return (this.random() * 2 - 1) * by;
  }

  private point(p: P, n: P, uv: readonly [number, number], kind: Green, light: number, sway: number): void {
    this.positions.push(...p);
    this.normals.push(...n);
    this.uvs.push(...uv);
    this.traits.push(kind, light, sway);
  }

  /** Joins the last `rows × columns` points to a skin. A row may have shrunk to one place: `open` leaves out what has no area there. */
  private join(rows: number, columns: number, open: (row: number, upper: boolean) => boolean = () => true): void {
    const first = this.positions.length / 3 - rows * columns;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < columns - 1; c++) {
        const [a, b] = [first + r * columns + c, first + (r + 1) * columns + c];
        if (open(r, false)) this.corners.push(a, a + 1, b + 1);
        if (open(r, true)) this.corners.push(a, b + 1, b);
      }
    }
  }

  /** A picture of a twig. `up` is where the twig grows to, `normal` how the crown as a whole faces the light there. */
  card(at: P, up: P, normal: P, size: readonly [number, number], twig: Twig, kind: Green, light: number, sway: number): this {
    const grow = unit(up);
    let side = cross(grow, normal);
    if (Math.hypot(...side) < 0.05) side = cross(grow, [0.3, 0.2, 0.9]);
    side = unit(side);
    const [w, h] = [size[0] / 2, size[1] / 2];
    const corner = (u: number, v: number): P => add(add(at, side, (u * 2 - 1) * w), grow, (v * 2 - 1) * h);
    const mirrored = this.random() < 0.5;
    const n = unit(normal);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) this.point(corner(u, v), n, inTwig(twig, mirrored ? 1 - u : u, v), kind, light, sway * (0.75 + 0.25 * v));
    this.join(2, 2);
    return this;
  }

  /** A fruit, half as `wide` and as `high` as given. It is a picture that always turns to the eye, so it is round from two triangles. */
  fruit(at: P, wide: number, high: number, light = 1, sway = 0): this {
    for (const corner of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) this.point(at, [wide, high, 0], corner, GREEN.fruit, light, sway);
    this.join(2, 2);
    return this;
  }

  /** A bent pipe through points with a radius at each. */
  tube(path: readonly (readonly [number, number, number, number])[], kind: Green, sides = 7, sway = 0, light = 1): this {
    const ring = (i: number): { p: P; n: P }[] => {
      const [x, y, z, r] = path[i] ?? [0, 0, 0, 0];
      const [a, b] = [path[Math.max(0, i - 1)] ?? [x, y, z], path[Math.min(path.length - 1, i + 1)] ?? [x, y, z]];
      const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const across = unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : UP));
      const other = cross(across, way);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const angle = (k / sides) * 2 * Math.PI;
        const n = add([across[0] * Math.cos(angle), across[1] * Math.cos(angle), across[2] * Math.cos(angle)], other, Math.sin(angle));
        return { p: add([x, y, z], n, r), n };
      });
    };
    let length = 0;
    path.forEach(([x, y, z], i) => {
      const [a, b, c] = path[i - 1] ?? [x, y, z];
      length += Math.hypot(x - a, y - b, z - c);
      ring(i).forEach(({ p, n }, k) => this.point(p, n, [k / sides, length], kind, light, (sway * i) / (path.length - 1)));
    });
    this.join(path.length, sides + 1);
    return this;
  }

  /** A ball, pressed flat along `flat` when `thin` is small. */
  ball(at: P, size: P, kind: Green, light = 1, sway = 0, turn = 0, [around, up]: readonly [number, number] = [7, 5]): this {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const spin = ([x, y, z]: P): P => [c * x + s * z, y, -s * x + c * z];
    for (let j = 0; j <= up; j++) {
      for (let i = 0; i <= around; i++) {
        const [a, b] = [(i / around) * 2 * Math.PI, (j / up) * Math.PI];
        const n: P = [Math.sin(b) * Math.cos(a), -Math.cos(b), Math.sin(b) * Math.sin(a)];
        this.point(add(at, spin([n[0] * size[0], n[1] * size[1], n[2] * size[2]])), unit(spin([n[0] / size[0], n[1] / size[1], n[2] / size[2]])), [i / around, j / up], kind, light, sway);
      }
    }
    this.join(up + 1, around + 1, (row, upper) => (upper ? row < up - 1 : row > 0));
    return this;
  }

  /** A strip through points, `wide` at each. Used for blades and for the halves of a frond. */
  strip(path: readonly P[], side: P, wide: readonly number[], normal: (t: number) => P, uv: (across: number, t: number) => [number, number], kind: Green, light: number, sway: number): this {
    path.forEach((middle, i) => {
      const t = i / (path.length - 1);
      for (const across of [0, 1]) this.point(add(middle, side, across * (wide[i] ?? 0)), normal(t), uv(across, t), kind, light, sway * t * t);
    });
    this.join(path.length, 2);
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    for (const [name, values, size] of [['position', this.positions, 3], ['normal', this.normals, 3], ['uv', this.uvs, 2], ['aTrait', this.traits, 3]] as const) {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    }
    return geometry.setIndex(new BufferAttribute(new Uint16Array(this.corners), 1));
  }
}

/** A point on a ball, spread evenly with the number of the point. */
function onBall(i: number, count: number): P {
  const y = 1 - (2 * (i + 0.5)) / count;
  const [r, angle] = [Math.sqrt(1 - y * y), i * 2.39996];
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

/** An umbrella pine: a bare trunk that leans, boughs like the ribs of a parasol, and a flat roof of needles. */
export function pine(): BufferGeometry {
  const plant = new Plant(11);
  plant.tube([[0, -0.1, 0, 0.42], [0.05, 0.5, 0, 0.3], [0.25, 2.6, 0.05, 0.25], [0.32, 4.6, 0.12, 0.22], [0.2, 5.8, 0.1, 0.17]], GREEN.bark, 9);
  const top: P = [0.2, 7.5, 0.1];
  for (let i = 0; i < 9; i++) {
    const [angle, out] = [i * 2.39996, 1.5 + 1.3 * plant.random()];
    const y = 4.4 + 0.16 * i;
    plant.tube([[0.28, y, 0.1, 0.12], [0.28 + Math.cos(angle) * out * 0.5, y + 1.1, 0.1 + Math.sin(angle) * out * 0.5, 0.08], [0.2 + Math.cos(angle) * out, 7.1, 0.1 + Math.sin(angle) * out, 0.035]], GREEN.bark, 5);
  }
  for (let i = 0; i < 230; i++) {
    const [r, angle] = [Math.sqrt((i + 0.5) / 230) * 3.5, i * 2.39996];
    // The roof is made of several cushions.
    const cushion = 0.3 * Math.sin(angle * 5 + r) * (r / 3.5);
    const y = top[1] + 1.15 * (1 - (r / 3.75) ** 2) + cushion + plant.shake(0.12);
    const flat: P = [Math.cos(angle) * r, 0, Math.sin(angle) * r];
    plant.card([top[0] + flat[0], y, top[2] + flat[2]], [flat[0] * 0.32 + plant.shake(0.8), 0.75, flat[2] * 0.32 + plant.shake(0.8)], [flat[0] * 0.3, 1.1 + cushion, flat[2] * 0.3], [1.25, 1.15], TWIG.needles, GREEN.pine, 0.72 + 0.28 * plant.random(), 0.5);
  }
  for (let i = 0; i < 70; i++) {
    const [r, angle] = [Math.sqrt((i + 0.5) / 70) * 3.2, i * 2.39996 + 1];
    const flat: P = [Math.cos(angle) * r, 0, Math.sin(angle) * r];
    plant.card([top[0] + flat[0], top[1] - 0.12 + 0.5 * (1 - (r / 3.4) ** 2) + plant.shake(0.15), top[2] + flat[2]], [flat[0] + plant.shake(0.6), 0.25, flat[2] + plant.shake(0.6)], [flat[0] * 0.5, -0.4, flat[2] * 0.5], [1.4, 1.1], TWIG.needles, GREEN.pine, 0.38, 0.4);
  }
  return plant.build();
}

/** A cypress: a dark flame. */
export function cypress(): BufferGeometry {
  const plant = new Plant(23);
  const profile = (t: number) => 0.74 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.88)) ** 0.62 * (1 - 0.3 * t);
  const HEIGHT = 8.6;
  plant.tube([[0, -0.1, 0, 0.16], [0, 0.8, 0, 0.12]], GREEN.bark, 6);
  const core = Array.from({ length: 9 }, (_, i): [number, number, number, number] => [0, 0.45 + (HEIGHT - 0.7) * (i / 8), 0, profile(i / 8) * 0.74]);
  plant.tube(core, GREEN.core, 8, 0.7, 0.4);
  for (let i = 0; i < 250; i++) {
    const t = ((i + 0.5) / 250) ** 0.92;
    const angle = i * 2.39996;
    const r = profile(t) * (0.9 + plant.shake(0.1));
    const out: P = [Math.cos(angle), 0.18, Math.sin(angle)];
    plant.card([out[0] * r, 0.55 + (HEIGHT - 0.75) * t, out[2] * r], [-out[0] * 0.14 + plant.shake(0.1), 1, -out[2] * 0.14 + plant.shake(0.1)], out, [0.62, 1.25 - 0.4 * t], TWIG.scales, GREEN.cypress, 0.7 + 0.3 * plant.random(), 0.25 + 0.9 * t * t);
  }
  return plant.build();
}

/** A round tree of the garden with fruit in it. */
export function lemonTree(): BufferGeometry {
  const plant = new Plant(37);
  plant.tube([[0, -0.1, 0, 0.12], [0.04, 0.7, 0.02, 0.09], [0.02, 1.3, 0, 0.08]], GREEN.bark, 6);
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.7;
    plant.tube([[0.02, 1.15, 0, 0.05], [Math.cos(angle) * 0.6, 2, Math.sin(angle) * 0.6, 0.02]], GREEN.bark, 4);
  }
  crown(plant, [0, 2.35, 0], [1.4, 1.15, 1.4], 150, [0.86, 0.86], TWIG.broad, GREEN.lemon);
  for (let i = 0; i < 26; i++) {
    const n = onBall(i, 26);
    if (n[1] > 0.62) continue;
    const hang: P = [n[0] * 1.42, 2.3 + n[1] * 1.1, n[2] * 1.42];
    plant.fruit(hang, 0.075, 0.1, 1, 0.4);
  }
  return plant.build();
}

/** Cards all over an uneven ball, darker towards its middle and its foot. */
function crown(plant: Plant, at: P, size: P, count: number, card: readonly [number, number], twig: Twig, kind: Green, sway = 0.6): void {
  for (let i = 0; i < count; i++) {
    const n = onBall(i, count);
    const deep = plant.random();
    const bulge = 0.84 + 0.16 * Math.sin(n[0] * 5 + at[0] * 3) * Math.cos(n[2] * 4.3 + 1) - 0.34 * deep * deep;
    const p: P = [at[0] + n[0] * size[0] * bulge, at[1] + n[1] * size[1] * bulge, at[2] + n[2] * size[2] * bulge];
    const grow: P = [n[0] + plant.shake(0.7), n[1] + 0.35 + plant.shake(0.5), n[2] + plant.shake(0.7)];
    plant.card(p, grow, [n[0], n[1] + 0.25, n[2]], [card[0] * (0.8 + 0.4 * plant.random()), card[1] * (0.8 + 0.4 * plant.random())], twig, kind, (0.62 + 0.38 * (1 - deep)) * (0.78 + 0.22 * n[1]), sway);
  }
}

/** An old olive tree: a split trunk and a silver crown one can look through. */
export function olive(): BufferGeometry {
  const plant = new Plant(41);
  plant.tube([[0, -0.1, 0, 0.42], [0.1, 0.45, 0.05, 0.3], [0.28, 1.1, -0.05, 0.22], [0.55, 1.9, 0.1, 0.14], [0.8, 2.7, 0.2, 0.06]], GREEN.bark, 8);
  plant.tube([[0, 0.2, 0, 0.3], [-0.22, 0.9, 0.12, 0.2], [-0.5, 1.7, 0.05, 0.13], [-0.75, 2.6, -0.2, 0.05]], GREEN.bark, 7);
  plant.tube([[0.25, 1.1, 0, 0.12], [0.1, 1.9, -0.55, 0.07], [0.05, 2.6, -0.85, 0.03]], GREEN.bark, 5);
  for (const [x, y, z, r] of [[0.8, 3, 0.25, 1.05], [-0.75, 2.9, -0.1, 1.1], [0.1, 3.35, -0.7, 0.95], [0, 3.5, 0.55, 0.9]] as const) crown(plant, [x, y, z], [r, r * 0.78, r], 58, [0.95, 0.95], TWIG.narrow, GREEN.olive, 0.8);
  return plant.build();
}

/** A bush of white, cream or apricot flowers. */
export function oleander(): BufferGeometry {
  const plant = new Plant(53);
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39996;
    plant.tube([[Math.cos(angle) * 0.12, 0, Math.sin(angle) * 0.12, 0.03], [Math.cos(angle) * 0.4, 1, Math.sin(angle) * 0.4, 0.015]], GREEN.stem, 4);
  }
  crown(plant, [0, 1.12, 0], [0.95, 0.95, 0.95], 72, [0.78, 0.86], TWIG.narrow, GREEN.oleander);
  crown(plant, [0, 1.2, 0], [1.08, 1.02, 1.08], 44, [0.5, 0.5], TWIG.flowers, GREEN.oleander);
  return plant.build();
}

/** A date palm. Its fronds are bent strips with leaflets on either side of the rib. */
export function palm(): BufferGeometry {
  const plant = new Plant(67);
  const HEIGHT = 6.4;
  plant.tube(Array.from({ length: 9 }, (_, i): [number, number, number, number] => {
    const t = i / 8;
    return [0.35 * t * t, -0.1 + HEIGHT * t, 0.12 * t * t, 0.27 - 0.08 * t + 0.12 * (1 - t) ** 6];
  }), GREEN.bark, 9, 0.1);
  const head: P = [0.35, HEIGHT - 0.1, 0.12];
  plant.ball([head[0], head[1] + 0.05, head[2]], [0.3, 0.42, 0.3], GREEN.bark, 0.8, 0.1);
  const FRONDS = 34;
  for (let i = 0; i < FRONDS; i++) {
    const age = i / FRONDS;
    const angle = i * 2.39996;
    const dry = i >= FRONDS - 5;
    const flat: P = [Math.cos(angle), 0, Math.sin(angle)];
    const [rise, long] = [1.32 - 1.75 * age, dry ? 1.7 : 2.6 + plant.shake(0.25)];
    const rib: P[] = [head];
    let slope = rise;
    const PIECES = 7;
    for (let k = 1; k <= PIECES; k++) {
      const last = rib[k - 1] ?? head;
      rib.push([last[0] + flat[0] * Math.cos(slope) * (long / PIECES), last[1] + Math.sin(slope) * (long / PIECES), last[2] + flat[2] * Math.cos(slope) * (long / PIECES)]);
      slope -= 0.13 + 0.05 * k * (0.6 + age * 0.5);
    }
    const wide = rib.map((_, k) => 0.62 * Math.sin(Math.PI * Math.min(0.97, 0.16 + (k / PIECES) * 0.8)) ** 0.75);
    for (const hand of [1, -1]) {
      // Both halves lift a little from the rib, as a young frond does.
      const side = unit([-flat[2] * hand, dry ? -0.7 : 0.38 - 0.5 * age, flat[0] * hand]);
      plant.strip(rib, side, wide, (t) => unit([flat[0] * (0.2 + t * 0.6) - side[0] * 0.35, 1 - 0.3 * t, flat[2] * (0.2 + t * 0.6) - side[2] * 0.35]), (across, t) => inTwig(TWIG.frond, across, t), dry ? GREEN.dry : GREEN.palm, dry ? 0.6 : 0.66 + 0.34 * (1 - age), 1.3);
    }
  }
  for (const angle of [0.6, 2.8, 4.7]) {
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    plant.tube([[head[0], head[1], head[2], 0.02], [head[0] + dx * 0.5, head[1] - 0.05, head[2] + dz * 0.5, 0.016], [head[0] + dx * 0.68, head[1] - 0.55, head[2] + dz * 0.68, 0.012]], GREEN.stem, 4, 0.3);
    for (let i = 0; i < 9; i++) plant.fruit([head[0] + dx * (0.62 + plant.shake(0.12)), head[1] - 0.45 - 0.05 * i + plant.shake(0.04), head[2] + dz * (0.62 + plant.shake(0.12))], 0.06, 0.07, 0.9, 0.3);
  }
  return plant.build();
}

/** A prickly pear: flat pads that grow out of each other, with fruit along their upper edges. */
export function pricklyPear(): BufferGeometry {
  const plant = new Plant(71);
  const grow = (foot: P, lean: number, turn: number, size: number, left: number): void => {
    const way: P = [Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn)];
    const middle = add(foot, way, size * 0.92);
    plant.ball(middle, [size * 0.74, size, size * 0.13], GREEN.cactus, 0.75 + 0.25 * plant.random(), 0, turn + 0.7, [6, 8]);
    if (left === 0 || plant.random() < 0.25) {
      for (let i = -1; i <= 1; i++) {
        const [c, s] = [Math.cos(turn + 0.7), Math.sin(turn + 0.7)];
        const off = i * size * 0.42;
        plant.fruit([middle[0] + c * off, middle[1] + size * (0.98 - 0.24 * i * i), middle[2] - s * off], 0.045, 0.07);
      }
      return;
    }
    const children = plant.random() < 0.6 ? 2 : 1;
    for (let k = 0; k < children; k++) grow(add(middle, way, size * 0.8), lean * 0.5 + (k * 2 - 1) * 0.42 + plant.shake(0.2), turn + plant.shake(0.8) + k * 1.4, size * (0.84 + 0.12 * plant.random()), left - 1);
  };
  for (let i = 0; i < 6; i++) grow([Math.cos(i * 1.1) * 0.34, -0.05, Math.sin(i * 1.1) * 0.34], 0.34 + plant.shake(0.12), i * 1.1, 0.3, 3);
  return plant.build();
}

/** An agave: a rosette of stiff blue blades with a pale edge. */
export function agave(): BufferGeometry {
  const plant = new Plant(83);
  for (let i = 0; i < 30; i++) {
    const [age, angle] = [i / 30, i * 2.39996];
    const flat: P = [Math.cos(angle), 0, Math.sin(angle)];
    const [rise, long] = [1.42 - 1.3 * age, 0.72 + 0.34 * age];
    const rib = Array.from({ length: 5 }, (_, k): P => {
      const t = k / 4;
      return [flat[0] * (0.05 + Math.cos(rise) * long * t), Math.sin(rise) * long * t - 0.14 * t * t * age, flat[2] * (0.05 + Math.cos(rise) * long * t)];
    });
    for (const hand of [1, -1]) {
      const side = unit([-flat[2] * hand, 0.42, flat[0] * hand]);
      plant.strip(rib, side, [0.055, 0.085, 0.08, 0.05, 0.002], () => unit([flat[0] * 0.5 - side[0] * 0.6, 0.9, flat[2] * 0.5 - side[2] * 0.6]), (across, t) => [across, t], GREEN.agave, 0.55 + 0.45 * age, 0);
    }
  }
  return plant.build();
}

/** A pot with a rim. `glazed` ones are majolica. */
function pot(plant: Plant, r: number, h: number, kind: Green): void {
  plant.tube([[0, 0, 0, r * 0.66], [0, h * 0.6, 0, r * 0.93], [0, h * 0.82, 0, r], [0, h * 0.83, 0, r * 1.1], [0, h, 0, r * 1.12], [0, h, 0, r * 0.94], [0, h * 0.9, 0, r * 0.9]], kind, 14);
  plant.ball([0, h * 0.88, 0], [r * 0.92, 0.03, r * 0.92], GREEN.core, 0.3, 0, 0, [8, 3]);
}

/** Flowers in a clay pot. */
export function potted(): BufferGeometry {
  const plant = new Plant(97);
  pot(plant, 0.23, 0.36, GREEN.pot);
  crown(plant, [0, 0.52, 0], [0.32, 0.24, 0.32], 22, [0.34, 0.34], TWIG.broad, GREEN.balcony, 0.2);
  crown(plant, [0, 0.58, 0], [0.36, 0.26, 0.36], 20, [0.26, 0.26], TWIG.flowers, GREEN.balcony, 0.2);
  return plant.build();
}

/** A small lemon tree in a large painted pot, as it stands on either side of a good door. */
export function pottedLemon(): BufferGeometry {
  const plant = new Plant(101);
  pot(plant, 0.34, 0.56, GREEN.glazed);
  plant.tube([[0, 0.45, 0, 0.04], [0.02, 1.2, 0, 0.03]], GREEN.bark, 5);
  crown(plant, [0.02, 1.62, 0], [0.56, 0.52, 0.56], 56, [0.46, 0.46], TWIG.broad, GREEN.lemon, 0.3);
  for (let i = 0; i < 13; i++) {
    const n = onBall(i, 13);
    if (n[1] < 0.7) plant.fruit([0.02 + n[0] * 0.58, 1.58 + n[1] * 0.5, n[2] * 0.58], 0.05, 0.068, 1, 0.2);
  }
  return plant.build();
}

/** What hangs over the railing of a balcony, 1.7 m wide. The railing stands at z = 0. */
export function trailing(): BufferGeometry {
  const plant = new Plant(109);
  for (let i = 0; i < 26; i++) {
    const x = -0.78 + (1.56 * (i + 0.5)) / 26 + plant.shake(0.06);
    const drop = plant.random();
    plant.card([x, 0.98 - 0.62 * drop * drop, 0.05 + 0.05 * plant.random()], [plant.shake(0.25), -1, 0.1], [plant.shake(0.4), 0.45, 1], [0.34, 0.46], TWIG.vine, GREEN.balcony, 0.7 + 0.3 * (1 - drop), 0.3);
  }
  for (let i = 0; i < 24; i++) {
    const x = -0.78 + (1.56 * (i + 0.5)) / 24 + plant.shake(0.08);
    const drop = plant.random();
    plant.card([x, 1.1 - 0.4 * drop, 0.09 + 0.05 * plant.random()], [plant.shake(0.5), 0.7, 0.4], [plant.shake(0.5), 0.7, 0.8], [0.26, 0.26], TWIG.flowers, GREEN.balcony, 1, 0.3);
  }
  return plant.build();
}

/** Vines over a pergola of 2.7 by 3.4 metres, laid at y = 0. */
export function arbour(): BufferGeometry {
  const plant = new Plant(127);
  for (let i = 0; i < 130; i++) {
    const [x, z] = [plant.shake(1.42), plant.shake(1.75)];
    const edge = Math.max(Math.abs(x) / 1.42, Math.abs(z) / 1.75);
    const low = edge > 0.86 ? plant.random() * 0.55 : 0;
    plant.card([x, 0.1 + plant.shake(0.1) - low, z], [plant.shake(1), plant.shake(0.35) - low, plant.shake(1)], [x * 0.14, 1, z * 0.14], [0.66, 0.66], TWIG.vine, GREEN.vine, 0.7 + 0.3 * plant.random(), 0.3);
  }
  plant.tube([[1.3, -2.6, 1.65, 0.05], [1.34, -1.2, 1.68, 0.045], [1.25, 0, 1.6, 0.035]], GREEN.bark, 5);
  return plant.build();
}
