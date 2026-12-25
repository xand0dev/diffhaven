import type { BufferGeometry } from 'three';
import type { BuildingKind, Parcel } from '../../../domain/types.ts';
import { Mold, type Level } from '../harbour/mold.ts';

/** Surfaces of a house. The number travels to the shader with every vertex. */
export const WALL = {
  /** Plaster with windows, and without. */
  wall: 0, plain: 1,
  /** Cornices, frames and other dressed stone; rough stone. */
  trim: 2, stone: 3,
  door: 4, sign: 5,
  /** Terrace floor, roof tiles, the skin of a dome. */
  floor: 6, tiles: 7, dome: 8,
  wood: 9, iron: 10,
  /** The underside of eaves and vaults. */
  eaves: 11,
  /** The large door of a boat shed. */
  gate: 12,
} as const;

/** One way to build a kind of building, and what the wall shader and the dressing have to know about it. */
export interface Design {
  readonly build: () => BufferGeometry;
  /** Metres from the highest point down to the ceiling of the last storey. */
  readonly crown: number;
  /** Share of the storeys at which a lower part ends; zero where the house is one block. */
  readonly step: number;
  /** Where the front wall stands, as a share of the depth. */
  readonly front: number;
  /** Half the width of the plate with the name, as a share of the width. */
  readonly sign: number;
  /** The edge along which a plant in bloom spreads: its level, half its width, and its back and front as shares of the plot. */
  readonly edge: { readonly level: Rung; readonly half: number; readonly z: Range };
}

type Range = readonly [number, number];
/** A level in metres from the street, from the top or from the step. */
type Rung = Exclude<Level, number>;
type Shift = (metres: number) => Rung;
const up: Shift = (metres) => ({ up: metres });
const down: Shift = (metres) => ({ down: metres });
const onStep: Shift = (metres) => ({ step: metres });

export const DOOR = 0.13;
export const SIGN = [3.3, 3.86] as const;
/** Above this height the name over the door ends and the first storey begins. */
export const GROUND_FLOOR = 4.05;
const STOREY = 3.15;

const PALAZZO = { step: 0, front: 0.44, sign: 0.31 } as const;
const PALAZZI: readonly Design[] = [
  { ...PALAZZO, build: hipped, crown: 2.35, edge: { level: down(1.86), half: 0.5, z: [-0.5, 0.5] } },
  { ...PALAZZO, build: loggia, crown: 5, edge: { level: down(3.95), half: 0.44, z: [-0.44, 0.44] } },
  { ...PALAZZO, build: terraced, crown: 3.15, edge: { level: down(1.95), half: 0.44, z: [-0.44, 0.44] } },
  { ...PALAZZO, build: stepped, crown: 2.3, step: 0.6, edge: { level: onStep(0.95), half: 0.44, z: [0, 0.44] } },
  { ...PALAZZO, build: baroque, crown: 3.1, edge: { level: down(2.2), half: 0.44, z: [-0.44, 0.44] } },
  { ...PALAZZO, build: vaulted, crown: 2.1, step: 0.55, edge: { level: onStep(0.75), half: 0.44, z: [0, 0.44] } },
];
const TOWER: Design = { ...PALAZZO, build: campanile, crown: 8, step: 0.34, edge: { level: onStep(0.05), half: 0.5, z: [-0.5, 0.5] } };
const PORTICO = { step: 0, front: 0.48, sign: 0.245, edge: { level: up(4.2), half: 0.47, z: [0.24, 0.48] } } as const;
const DOMED: Design = { ...PORTICO, build: domed, crown: 3.3 };
const LOW_DOMED: Design = { ...PORTICO, build: lowDomed, crown: 1.7 };
const SHEDS: Design = { build: sheds, crown: 2, step: 0, front: 0.47, sign: 0.29, edge: { level: down(1.9), half: 0.495, z: [-0.48, 0.49] } };
const CUBES: Design = { build: cubes, crown: 1.2, step: 0, front: 0.46, sign: 0.29, edge: { level: down(0.55), half: 0.42, z: [-0.46, 0.46] } };
const ROW: Design = { build: row, crown: 0, step: 0, front: 0.46, sign: 0.235, edge: { level: down(1.75), half: 0.5, z: [-0.44, 0.47] } };

export const DESIGNS: readonly Design[] = [...PALAZZI, TOWER, DOMED, LOW_DOMED, SHEDS, CUBES, ROW];

/** How many of twelve houses in a quarter of each colour family are built in which way, in the order of `PALAZZI`. */
const CUSTOMS: readonly (readonly number[])[] = [[4, 3, 2, 3, 0, 0], [0, 0, 4, 0, 0, 8], [2, 3, 0, 1, 6, 0], [5, 1, 0, 2, 4, 0], [3, 0, 4, 5, 0, 0]];

function palazzo(height: number, tone: number, seed: number): Design {
  const customs = CUSTOMS[tone % CUSTOMS.length] ?? [1];
  let pick = ((seed * 13) % 1) * 12;
  const found = customs.findIndex((share) => (pick -= share) < 0);
  // Under a low roof there is no room for galleries.
  if (height < 9.4) return PALAZZI[tone === 1 && height > 7.6 ? 2 : 0] as Design;
  return PALAZZI[Math.max(0, found)] as Design;
}

/** Tall houses are towers with a belfry, low ones palazzi of six kinds. Colour family and seed decide, so a commit always builds the same street. */
export function designOf({ kind, height, seed, tone }: Parcel): Design {
  switch (kind) {
    case 'tower': return height > 20 ? TOWER : palazzo(height, tone, seed);
    case 'library': return height < 7.4 ? LOW_DOMED : DOMED;
    case 'workshop': return SHEDS;
    case 'warehouse': return CUBES;
    case 'group': return ROW;
  }
}

/** Windows of a front: how many side by side, how many storeys, how high each is, and where a lower part of the house ends. */
export interface Storeys {
  readonly columns: number;
  readonly count: number;
  readonly high: number;
  readonly step: number;
}

export function storeysOf(parcel: Parcel, { crown, step }: Design): Storeys {
  const room = parcel.height - crown - GROUND_FLOOR;
  const count = Math.max(0, Math.round(room / STOREY - 0.12));
  const high = count > 0 ? room / count : STOREY;
  const columns = parcel.kind === 'group' ? 4 : 2;
  return { columns, count, high, step: step > 0 ? GROUND_FLOOR + high * Math.max(1, Math.round(count * step)) + 0.2 : 0 };
}

/** Metres above the street at which the edge for a plant lies. */
export function edgeOf(parcel: Parcel, design: Design): number {
  const { level } = design.edge;
  return 'up' in level ? level.up : 'down' in level ? parcel.height - level.down : storeysOf(parcel, design).step + level.step;
}

export const ARCHITECTURE: Readonly<Record<BuildingKind, readonly Design[]>> = {
  tower: [...PALAZZI, TOWER], library: [DOMED, LOW_DOMED], workshop: [SHEDS], warehouse: [CUBES], group: [ROW],
};

/** Nominal size of a plot, for curves that must look round on every plot. */
const WIDE = { tower: 6.9, library: 9.1, workshop: 9.4, warehouse: 9.5, group: 9.8 } as const;

/** Entrance and the panel with the name of the file. */
function entrance(mold: Mold, front: number, head = 3.1, sign = 0.31): void {
  mold.quad([-DOOR, { up: 0 }, front], [DOOR, { up: 0 }, front], [DOOR, { up: head }, front], [-DOOR, { up: head }, front], [0, 0, 1], WALL.door);
  const [low, high] = [up(SIGN[0]), up(SIGN[1])];
  mold.box([-sign, sign], [up(SIGN[0] - 0.05), up(SIGN[1] + 0.05)], [front - 0.006, front + 0.004], WALL.trim);
  mold.quad([-sign + 0.006, low, front + 0.006], [sign - 0.006, low, front + 0.006], [sign - 0.006, high, front + 0.006], [-sign + 0.006, high, front + 0.006], [0, 0, 1], WALL.sign);
}

/** Four slopes with a short ridge, a board along the eaves and their underside. `low` is the level of the eaves, `high` that of the ridge. */
function hip(mold: Mold, [x0, x1]: Range, [z0, z1]: Range, low: Level, high: Level, under: Level, ridge = 0.1): void {
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [a, b] = [cx - ridge * (x1 - x0), cx + ridge * (x1 - x0)];
  mold.facet([x0, low, z1], [x1, low, z1], [b, high, cz], [a, high, cz], WALL.tiles);
  mold.facet([x1, low, z0], [x0, low, z0], [a, high, cz], [b, high, cz], WALL.tiles);
  mold.facet([x1, low, z1], [x1, low, z0], [b, high, cz], [b, high, cz], WALL.tiles);
  mold.facet([x0, low, z0], [x0, low, z1], [a, high, cz], [a, high, cz], WALL.tiles);
  rim(mold, [x0, x1], [z0, z1], low, under);
}

/** Edge and underside of a roof. */
function rim(mold: Mold, x: Range, z: Range, low: Level, under: Level): void {
  mold.quad([x[0], under, z[1]], [x[1], under, z[1]], [x[1], low, z[1]], [x[0], low, z[1]], [0, 0, 1], WALL.eaves);
  mold.quad([x[1], under, z[0]], [x[0], under, z[0]], [x[0], low, z[0]], [x[1], low, z[0]], [0, 0, -1], WALL.eaves);
  mold.quad([x[1], under, z[1]], [x[1], under, z[0]], [x[1], low, z[0]], [x[1], low, z[1]], [1, 0, 0], WALL.eaves);
  mold.quad([x[0], under, z[0]], [x[0], under, z[1]], [x[0], low, z[1]], [x[0], low, z[0]], [-1, 0, 0], WALL.eaves);
  mold.soffit(x, under, z, WALL.eaves);
}

/** A ring of dressed stone around a block. */
function course(mold: Mold, x: Range, z: Range, from: Level, to: Level, out = 0.018): void {
  mold.box([x[0] - out, x[1] + out], [from, to], [z[0] - out, z[1] + out], WALL.trim);
  mold.soffit([x[0] - out, x[1] + out], from, [z[0] - out, z[1] + out], WALL.eaves);
}

/** A wall around a terrace, with a coping. The floor lies at \`floor\`. */
function parapet(mold: Mold, x: Range, z: Range, floor: Level, from: Level, to: Level): void {
  const t = 0.028;
  mold.quad([x[0], floor, z[1]], [x[1], floor, z[1]], [x[1], floor, z[0]], [x[0], floor, z[0]], [0, 1, 0], WALL.floor);
  for (const [xs, zs] of [[x, [z[1] - t, z[1]]], [x, [z[0], z[0] + t]], [[x[0], x[0] + t], z], [[x[1] - t, x[1]], z]] as const) mold.box(xs, [from, to], zs, WALL.plain, WALL.trim);
}

interface Arcade {
  readonly x: Range;
  readonly z: Range;
  readonly bays: number;
  /** Half the opening of an arch, as a share of the plot. */
  readonly half: number;
  readonly foot: number;
  readonly spring: number;
  readonly head: number;
  readonly level: Shift;
  /** Metres of the plot along the arcade. */
  readonly wide: number;
  readonly part: number;
}

const STEPS = 9;

/** A wall with arches, seen from +z, as thick as \`z\` says. */
function arcade(mold: Mold, { x: [x0, x1], z: [back, front], bays, half, foot, spring, head, level, wide, part }: Arcade): void {
  const bay = (x1 - x0) / bays;
  for (let i = 0; i < bays; i++) {
    const [left, right] = [x0 + i * bay, x0 + (i + 1) * bay];
    const middle = (left + right) / 2;
    const [a, b] = [middle - half, middle + half];
    for (const [from, to] of [[left, a], [b, right]] as const) mold.quad([from, level(foot), front], [to, level(foot), front], [to, level(head), front], [from, level(head), front], [0, 0, 1], part);
    mold.quad([a, level(foot), front], [a, level(foot), back], [a, level(spring), back], [a, level(spring), front], [1, 0, 0], WALL.trim);
    mold.quad([b, level(foot), back], [b, level(foot), front], [b, level(spring), front], [b, level(spring), back], [-1, 0, 0], WALL.trim);
    const at = (k: number) => {
      const angle = Math.PI * (1 - k / STEPS);
      return { x: middle + Math.cos(angle) * half, y: spring + Math.sin(angle) * half * wide, n: [-Math.cos(angle) * wide, -Math.sin(angle), 0] as const };
    };
    for (let k = 0; k < STEPS; k++) {
      const [p, q] = [at(k), at(k + 1)];
      mold.quad([p.x, level(p.y), front], [q.x, level(q.y), front], [q.x, level(head), front], [p.x, level(head), front], [0, 0, 1], part);
      const n = at(k + 0.5).n;
      mold.quad([p.x, level(p.y), back], [q.x, level(q.y), back], [q.x, level(q.y), front], [p.x, level(p.y), front], n, WALL.trim);
    }
  }
}

/** Half a ball, or a flatter one, on a round drum. Heights are metres from the top. */
function dome(mold: Mold, [cx, cz]: readonly [number, number], radius: number, top: number, high: number, drum: number, round = 1): void {
  const ring = (y: number, r: number) => Array.from({ length: 25 }, (_, i): [number, number, number] => {
    const angle = (-i / 24) * 2 * Math.PI;
    return [cx + Math.sin(angle) * r, y, cz + Math.cos(angle) * r * round];
  });
  const rows = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 9) * (Math.PI / 2);
    return ring(-top - high + Math.sin(angle) * high, Math.cos(angle) * radius);
  });
  mold.skin([ring(-top - high - drum, radius * 1.05), ring(-top - high, radius * 1.05)], WALL.plain, 2);
  mold.skin([ring(-top - high, radius * 1.09), ring(-top - high + 0.1, radius * 1.09), ring(-top - high + 0.1, radius)], WALL.trim, 2);
  mold.skin(rows, WALL.dome, 2);
  mold.skin([ring(-top - 0.06, 0.012), ring(-top + 0.12, 0.022), ring(-top + 0.24, 0.012), ring(-top + 0.42, 0.001)], WALL.trim, 2);
}

/** A shallow foot of stone, which keeps the damp away from the plaster. */
function plinth(mold: Mold, x: Range, z: Range): void {
  mold.box([x[0] - 0.008, x[1] + 0.008], [up(0), up(0.55)], [z[0] - 0.008, z[1] + 0.008], WALL.stone, WALL.trim);
}

const BODY: Range = [-0.44, 0.44];
const EAVES: Range = [-0.5, 0.5];

/** Source files, first design: a plastered block under four slopes of tiles. */
function hipped(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), down(1.9)], BODY, WALL.wall);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  course(mold, BODY, BODY, down(2.35), down(2.05), 0.026);
  hip(mold, EAVES, EAVES, down(1.92), down(0), down(2.06));
  entrance(mold, 0.449);
  return mold.build();
}

/** Second design: the last storey is an open gallery. */
function loggia(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), down(4.75)], BODY, WALL.wall, WALL.floor);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  course(mold, BODY, BODY, down(4.95), down(4.75), 0.024);
  // Behind the gallery the house goes on.
  mold.box([-0.44, 0.44], [down(4.75), down(1.7)], [-0.44, 0.1], WALL.plain);
  arcade(mold, { x: BODY, z: [0.38, 0.44], bays: 3, half: 0.108, foot: -4.75, spring: -2.75, head: -1.7, level: (y) => down(-y), wide: WIDE.tower, part: WALL.plain });
  for (const [x0, x1] of [[-0.44, -0.4], [0.4, 0.44]] as const) mold.box([x0, x1], [down(4.75), down(1.7)], [0.1, 0.4], WALL.plain);
  for (const x of [-0.293, 0, 0.293]) mold.box([x - 0.1, x + 0.1], [down(4.75), down(3.95)], [0.4, 0.415], WALL.trim);
  hip(mold, EAVES, EAVES, down(1.72), down(0), down(1.86));
  entrance(mold, 0.449);
  return mold.build();
}

/** Third design: a roof to live on, with a room for the stairs and a pergola. */
function terraced(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), down(2.9)], BODY, WALL.wall);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  course(mold, BODY, BODY, down(3.12), down(2.9), 0.022);
  parapet(mold, BODY, BODY, down(2.88), down(2.95), down(1.95));
  mold.box([-0.42, -0.06], [down(2.9), down(0.62)], [-0.42, 0.02], WALL.plain);
  const [x0, x1] = [-0.46, -0.02];
  mold.facet([x0, down(0.75), 0.07], [x1, down(0.75), 0.07], [x1, down(0), -0.45], [x0, down(0), -0.45], WALL.tiles);
  mold.facet([x1, down(0.88), 0.07], [x1, down(0.88), -0.45], [x1, down(0), -0.45], [x1, down(0.75), 0.07], WALL.plain);
  mold.facet([x0, down(0.88), -0.45], [x0, down(0.88), 0.07], [x0, down(0.75), 0.07], [x0, down(0), -0.45], WALL.plain);
  mold.quad([x1, down(0.88), -0.45], [x0, down(0.88), -0.45], [x0, down(0), -0.45], [x1, down(0), -0.45], [0, 0, -1], WALL.plain);
  mold.quad([x0, down(0.88), 0.07], [x1, down(0.88), 0.07], [x1, down(0.75), 0.07], [x0, down(0.75), 0.07], [0, 0, 1], WALL.eaves);
  pergola(mold, [0.02, 0.4], [-0.38, 0.12], down, 2.88, 0.5);
  entrance(mold, 0.449);
  return mold.build();
}

/** Posts and beams for vines. Heights are metres from the level that \`level\` reads. */
function pergola(mold: Mold, x: Range, z: Range, level: Shift, floor: number, top: number): void {
  for (const px of [x[0], x[1] - 0.016]) for (const pz of [z[0], z[1] - 0.016]) mold.box([px, px + 0.016], [level(floor), level(top)], [pz, pz + 0.016], WALL.wood);
  for (const pz of [z[0], z[1] - 0.016]) mold.box([x[0] - 0.02, x[1] + 0.02], [level(top), level(top - 0.12)], [pz, pz + 0.016], WALL.wood);
  for (let i = 0; i <= 6; i++) {
    const at = x[0] + ((x[1] - x[0] - 0.012) * i) / 6;
    mold.box([at, at + 0.012], [level(top - 0.12), level(top - 0.2)], [z[0] - 0.03, z[1] + 0.03], WALL.wood);
  }
}

/** Fourth design: the house steps back from the street, and the roof of the lower half is a garden. */
function stepped(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), onStep(0)], [-0.02, 0.44], WALL.wall);
  mold.box(BODY, [up(0), down(1.75)], [-0.44, 0], WALL.wall);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  course(mold, BODY, [0.02, 0.44], onStep(-0.2), onStep(0), 0.02);
  parapet(mold, BODY, [0, 0.44], onStep(0.02), onStep(-0.05), onStep(0.95));
  course(mold, BODY, [-0.44, 0], down(2.2), down(1.92), 0.024);
  // Two slopes with the ridge along the street.
  const [x0, x1, back, front, ridge] = [-0.5, 0.5, -0.5, 0.06, -0.22];
  mold.facet([x0, down(1.78), front], [x1, down(1.78), front], [x1, down(0), ridge], [x0, down(0), ridge], WALL.tiles);
  mold.facet([x1, down(1.78), back], [x0, down(1.78), back], [x0, down(0), ridge], [x1, down(0), ridge], WALL.tiles);
  for (const [x, sign] of [[0.44, 1], [-0.44, -1]] as const) {
    const corners = [[x, down(1.8), -0.44], [x, down(1.8), 0], [x, down(0.1), ridge], [x, down(0.1), ridge]] as const;
    const [a, b, c, d] = corners;
    if (sign > 0) mold.quad(b, a, c, d, [1, 0, 0], WALL.plain);
    else mold.quad(a, b, c, d, [-1, 0, 0], WALL.plain);
  }
  rim(mold, [x0, x1], [back, front], down(1.78), down(1.92));
  entrance(mold, 0.449);
  return mold.build();
}

/** Fifth design: a palace of the town that was rebuilt after the earthquake, with pilasters, a curved gable and urns against the sky. */
function baroque(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), down(2.9)], BODY, WALL.wall);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  for (const x of [-0.42, -0.135, 0.135, 0.42]) {
    mold.box([x - 0.024, x + 0.024], [up(0.55), up(GROUND_FLOOR - 0.12)], [0.43, 0.458], WALL.trim);
    mold.box([x - 0.024, x + 0.024], [up(GROUND_FLOOR + 0.1), down(3.45)], [0.43, 0.456], WALL.trim);
    mold.box([x - 0.036, x + 0.036], [down(3.45), down(3.2)], [0.43, 0.466], WALL.trim);
  }
  course(mold, BODY, BODY, down(3.2), down(3.02), 0.024);
  course(mold, BODY, BODY, down(3.02), down(2.88), 0.045);
  parapet(mold, BODY, BODY, down(2.86), down(2.9), down(2.2));
  // The gable: a round head between two hollow shoulders.
  const profile = (x: number): number => {
    const a = Math.abs(x) / 0.3;
    if (a > 1) return 2.2;
    return a < 0.42 ? 0.86 * (a / 0.42) ** 2 : 2.2 - 1.0 * ((1 - a) / 0.58) ** 1.9;
  };
  const steps = 20;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [-0.3 + (0.6 * i) / steps, -0.3 + (0.6 * (i + 1)) / steps];
    const [p, q] = [profile(a), profile(b)];
    mold.quad([a, down(2.9), 0.452], [b, down(2.9), 0.452], [b, down(q), 0.452], [a, down(p), 0.452], [0, 0, 1], WALL.plain);
    mold.quad([b, down(2.9), 0.4], [a, down(2.9), 0.4], [a, down(p), 0.4], [b, down(q), 0.4], [0, 0, -1], WALL.plain);
    mold.facet([a, down(p), 0.466], [b, down(q), 0.466], [b, down(q), 0.39], [a, down(p), 0.39], WALL.trim);
    mold.quad([a, down(p + 0.14), 0.466], [b, down(q + 0.14), 0.466], [b, down(q), 0.466], [a, down(p), 0.466], [0, 0, 1], WALL.trim);
  }
  // A blind round window, and urns on the corners.
  const eye = (r: number, z: number) => Array.from({ length: 17 }, (_, i): [number, number, number] => [Math.cos((i / 16) * 2 * Math.PI) * r * 0.145, -1.55 + Math.sin((i / 16) * 2 * Math.PI) * r, z]);
  mold.skin([eye(0.52, 0.453), eye(0.5, 0.47), eye(0.34, 0.47), eye(0.32, 0.454)], WALL.trim, 2);
  for (const [x, z] of [[-0.42, 0.42], [0.42, 0.42], [-0.42, -0.42], [0.42, -0.42]] as const) {
    const ring = (y: number, r: number) => Array.from({ length: 11 }, (_, i): [number, number, number] => [x + Math.sin((-i / 10) * 2 * Math.PI) * r, y, z + Math.cos((-i / 10) * 2 * Math.PI) * r]);
    mold.skin([ring(-2.2, 0.035), ring(-2.05, 0.032), ring(-1.95, 0.014), ring(-1.7, 0.036), ring(-1.45, 0.042), ring(-1.36, 0.024), ring(-1.2, 0.012), ring(-1, 0.001)], WALL.trim, 2);
  }
  entrance(mold, 0.449);
  return mold.build();
}

/** Sixth design: a house of the islands, whitewashed, under a shallow vault, with round white pillars and reeds over its terrace. */
function vaulted(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), onStep(0)], [-0.02, 0.44], WALL.wall);
  mold.box(BODY, [up(0), down(1.15)], [-0.44, 0], WALL.wall);
  plinth(mold, BODY, BODY);
  parapet(mold, BODY, [0, 0.44], onStep(0.02), onStep(-0.05), onStep(0.75));
  // The vault runs along the street. Rain is precious here: a rim leads it to the cistern.
  const arc = Array.from({ length: 11 }, (_, i): readonly [number, number] => [0.01 - 0.46 * (i / 10), -1.15 + Math.sin((i / 10) * Math.PI) * 1.12]);
  mold.skin([-0.43, 0.43].map((x) => arc.map(([z, y]): [number, number, number] => [x, y, z])).reverse(), WALL.plain, 2);
  for (const [x, sign] of [[0.43, 1], [-0.43, -1]] as const) {
    arc.slice(1).forEach((next, i) => {
      const here = arc[i] ?? next;
      const [a, b] = sign > 0 ? [here, next] : [next, here];
      mold.quad([x, down(1.15), a[0]], [x, down(1.15), b[0]], [x, down(-b[1]), b[0]], [x, down(-a[1]), a[0]], [sign, 0, 0], WALL.plain);
    });
  }
  course(mold, BODY, [-0.45, 0.01], down(1.2), down(1.05), 0.012);
  for (const x of [-0.38, 0, 0.38]) {
    const ring = (y: number, r: number) => Array.from({ length: 13 }, (_, i): [number, number, number] => [x + Math.sin((-i / 12) * 2 * Math.PI) * r, y, 0.39 + Math.cos((-i / 12) * 2 * Math.PI) * r]);
    mold.skin([ring(0.02, 0.042), ring(2.05, 0.036), ring(2.05, 0.05), ring(2.2, 0.05), ring(2.2, 0.001)], WALL.plain, 3);
  }
  mold.box([-0.44, 0.44], [onStep(2.2), onStep(2.32)], [0.375, 0.405], WALL.wood);
  mold.soffit([-0.44, 0.44], onStep(2.2), [0.375, 0.405], WALL.wood);
  for (let i = 0; i <= 12; i++) {
    const x = -0.43 + (0.85 * i) / 12;
    mold.box([x, x + 0.011], [onStep(2.32), onStep(2.4)], [0, 0.45], WALL.wood);
  }
  mold.box([-0.44, 0.44], [onStep(2.4), onStep(2.45)], [0.02, 0.36], WALL.wood);
  mold.soffit([-0.44, 0.44], onStep(2.4), [0.02, 0.36], WALL.wood);
  entrance(mold, 0.449);
  return mold.build();
}

/** The longest source files: a tower with a belfry that grows out of a house. */
function campanile(): BufferGeometry {
  const mold = new Mold();
  mold.box(BODY, [up(0), onStep(0)], BODY, WALL.wall);
  plinth(mold, BODY, BODY);
  course(mold, BODY, BODY, up(GROUND_FLOOR - 0.1), up(GROUND_FLOOR + 0.05));
  course(mold, BODY, BODY, onStep(-0.25), onStep(0), 0.026);
  const [half, eaves] = [0.3, 0.5];
  for (const [a, b, c, d] of [
    [[-eaves, eaves], [eaves, eaves], [half, half], [-half, half]], [[eaves, -eaves], [-eaves, -eaves], [-half, -half], [half, -half]],
    [[eaves, eaves], [eaves, -eaves], [half, -half], [half, half]], [[-eaves, -eaves], [-eaves, eaves], [-half, half], [-half, -half]],
  ] as const) mold.facet([a[0], onStep(0.05), a[1]], [b[0], onStep(0.05), b[1]], [c[0], onStep(0.95), c[1]], [d[0], onStep(0.95), d[1]], WALL.tiles);
  rim(mold, EAVES, EAVES, onStep(0.05), onStep(-0.08));
  const shaft: Range = [-half, half];
  mold.box(shaft, [onStep(0), down(7.4)], shaft, WALL.wall, WALL.floor);
  course(mold, shaft, shaft, down(7.65), down(7.35), 0.026);
  // Four corners and four arches hold the roof of the belfry.
  arcade(mold, { x: shaft, z: [half - 0.06, half], bays: 2, half: 0.095, foot: -7.35, spring: -4.5, head: -3.05, level: (y) => down(-y), wide: WIDE.tower, part: WALL.plain });
  for (const [x0, x1] of [[-half, -half + 0.06], [half - 0.06, half]] as const) {
    for (const [z0, z1] of [[-half, -half + 0.09], [-0.045, 0.045], [half - 0.12, half - 0.06]] as const) mold.box([x0, x1], [down(7.35), down(3.05)], [z0, z1], WALL.plain);
    mold.box([x0, x1], [down(4), down(3.05)], [-half, half - 0.06], WALL.plain);
    mold.soffit([x0, x1], down(4), [-half, half - 0.06], WALL.eaves);
  }
  mold.box([-half, half], [down(4), down(3.05)], [-half, -half + 0.06], WALL.plain);
  for (const x of [-half, -0.045, half - 0.09]) mold.box([x, x + 0.09], [down(7.35), down(4)], [-half, -half + 0.06], WALL.plain);
  course(mold, shaft, shaft, down(3.05), down(2.75), 0.03);
  hip(mold, [-0.35, 0.35], [-0.35, 0.35], down(2.75), down(0), down(2.78), 0);
  entrance(mold, 0.449);
  return mold.build();
}

/** Documents: a hall behind three arches, and a red dome over it, as the Normans had them built in Palermo. */
function domed(): BufferGeometry {
  const mold = portico();
  mold.box([-0.45, 0.45], [up(0), down(3.05)], [-0.46, 0.24], WALL.wall, WALL.floor);
  course(mold, [-0.45, 0.45], [-0.46, 0.24], down(3.3), down(3.05), 0.014);
  merlons(mold, [-0.45, 0.45], [-0.46, 0.24], down, 3.05, 2.72);
  dome(mold, [0, -0.11], 0.235, 0.42, 2.05, 0.6, 1.06);
  return mold.build();
}

function lowDomed(): BufferGeometry {
  const mold = portico();
  mold.box([-0.45, 0.45], [up(0), down(1.6)], [-0.46, 0.24], WALL.wall, WALL.floor);
  course(mold, [-0.45, 0.45], [-0.46, 0.24], down(1.75), down(1.6), 0.014);
  dome(mold, [0, -0.11], 0.21, 0.42, 1.02, 0.18, 1.06);
  return mold.build();
}

/** Three arches in front of the hall. */
function portico(): Mold {
  const mold = new Mold();
  const [front, back] = [0.48, 0.24];
  arcade(mold, { x: [-0.47, 0.47], z: [0.42, front], bays: 3, half: 0.124, foot: 0, spring: 2.02, head: 4.2, level: up, wide: WIDE.library, part: WALL.stone });
  for (const [x0, x1] of [[-0.47, -0.43], [0.43, 0.47]] as const) mold.box([x0, x1], [up(0), up(4.2)], [back, 0.43], WALL.stone);
  mold.soffit([-0.44, 0.44], up(3.4), [back, 0.44], WALL.eaves);
  mold.quad([-0.47, up(4.2), front], [0.47, up(4.2), front], [0.47, up(4.2), back], [-0.47, up(4.2), back], [0, 1, 0], WALL.floor);
  course(mold, [-0.47, 0.47], [back, front], up(4.08), up(4.2), 0.01);
  mold.quad([-DOOR, up(0), back + 0.004], [DOOR, up(0), back + 0.004], [DOOR, up(3), back + 0.004], [-DOOR, up(3), back + 0.004], [0, 0, 1], WALL.door);
  mold.box([-0.25, 0.25], [up(SIGN[0] - 0.05), up(SIGN[1] + 0.05)], [front - 0.004, front + 0.005], WALL.trim);
  mold.quad([-0.245, up(SIGN[0]), front + 0.007], [0.245, up(SIGN[0]), front + 0.007], [0.245, up(SIGN[1]), front + 0.007], [-0.245, up(SIGN[1]), front + 0.007], [0, 0, 1], WALL.sign);
  return mold;
}

/** Teeth along the edge of a roof. */
function merlons(mold: Mold, x: Range, z: Range, level: Shift, from: number, to: number): void {
  const count = 9;
  for (let i = 0; i < count; i++) {
    const [a, b] = [x[0] + ((x[1] - x[0]) * (i + 0.2)) / count, x[0] + ((x[1] - x[0]) * (i + 0.8)) / count];
    mold.box([a, b], [level(from), level(to)], [z[1] - 0.02, z[1]], WALL.stone).box([a, b], [level(from), level(to)], [z[0], z[0] + 0.02], WALL.stone);
    const [c, d] = [z[0] + ((z[1] - z[0]) * (i + 0.2)) / count, z[0] + ((z[1] - z[0]) * (i + 0.8)) / count];
    mold.box([x[0], x[0] + 0.02], [level(from), level(to)], [c, d], WALL.stone).box([x[1] - 0.02, x[1]], [level(from), level(to)], [c, d], WALL.stone);
  }
}

/** Tests: three boat sheds side by side, each with a gable to the street. */
function sheds(): BufferGeometry {
  const mold = new Mold();
  const front = 0.47;
  const eaves = 1.9;
  mold.box([-0.485, 0.485], [up(0), down(eaves)], [-0.47, front], WALL.wall, WALL.floor);
  plinth(mold, [-0.485, 0.485], [-0.47, front]);
  const bays = 3;
  for (let i = 0; i < bays; i++) {
    const [x0, x1] = [-0.485 + (0.97 * i) / bays, -0.485 + (0.97 * (i + 1)) / bays];
    const middle = (x0 + x1) / 2;
    mold.quad([x0, down(eaves), front], [x1, down(eaves), front], [middle, down(0.12), front], [middle, down(0.12), front], [0, 0, 1], WALL.plain);
    mold.quad([x1, down(eaves), -0.47], [x0, down(eaves), -0.47], [middle, down(0.12), -0.47], [middle, down(0.12), -0.47], [0, 0, -1], WALL.plain);
    const [a, b] = [i === 0 ? -0.5 : x0, i === bays - 1 ? 0.5 : x1];
    const lower = eaves + (i === 0 || i === bays - 1 ? 0.12 : 0);
    mold.facet([a, down(a === x0 ? eaves : lower), -0.49], [a, down(a === x0 ? eaves : lower), 0.495], [middle, down(0), 0.495], [middle, down(0), -0.49], WALL.tiles);
    mold.facet([b, down(b === x1 ? eaves : lower), 0.495], [b, down(b === x1 ? eaves : lower), -0.49], [middle, down(0), -0.49], [middle, down(0), 0.495], WALL.tiles);
    // The thickness of the tiles over the gable.
    mold.facet([a, down(lower + 0.12), 0.495], [middle, down(0.14), 0.495], [middle, down(0), 0.495], [a, down(lower), 0.495], WALL.eaves);
    mold.facet([middle, down(0.14), 0.495], [b, down(lower + 0.12), 0.495], [b, down(lower), 0.495], [middle, down(0), 0.495], WALL.eaves);
    if (i !== 1) {
      const half = 0.112;
      mold.quad([middle - half, up(0), front + 0.004], [middle + half, up(0), front + 0.004], [middle + half, up(3.1), front + 0.004], [middle - half, up(3.1), front + 0.004], [0, 0, 1], WALL.gate);
    }
  }
  entrance(mold, front + 0.006, 3, 0.29);
  return mold.build();
}

/** Resources: whitewashed cubes of the islands, with an outer stair and a roof of reeds. */
function cubes(): BufferGeometry {
  const mold = new Mold();
  const front = 0.46;
  mold.box([-0.38, 0.46], [up(0), down(1.05)], [-0.46, front], WALL.wall);
  parapet(mold, [-0.38, 0.46], [-0.46, front], down(1), down(1.1), down(0.55));
  mold.box([0.02, 0.45], [down(1.05), down(0)], [-0.45, -0.06], WALL.plain, WALL.trim);
  // Steps along the side, up to a landing.
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const [z0, z1] = [0.36 - (0.62 * (i + 1)) / steps, 0.36 - (0.62 * i) / steps];
    mold.box([-0.485, -0.38], [up(0), up((3.1 * (i + 1)) / steps)], [z0, z1], WALL.plain, WALL.trim);
  }
  mold.box([-0.485, -0.38], [up(0), up(3.1)], [-0.44, -0.26], WALL.plain, WALL.trim);
  entrance(mold, front + 0.006, 2.9, 0.29);
  return mold.build();
}

/** Several files under one address: narrow houses of fishermen, each in its own colour and with its own roof. */
function row(): BufferGeometry {
  const mold = new Mold();
  const houses = [
    { x: [-0.5, -0.25], z: [-0.44, 0.46], top: 1.75, roof: 'gable' },
    { x: [-0.25, 0], z: [-0.46, 0.43], top: 0.95, roof: 'flat' },
    { x: [0, 0.25], z: [-0.46, 0.46], top: 1.35, roof: 'gable' },
    { x: [0.25, 0.5], z: [-0.42, 0.44], top: 2.4, roof: 'flat' },
  ] as const;
  for (const { x, z, top, roof } of houses) {
    mold.box(x, [up(0), down(top)], z, WALL.wall);
    if (roof === 'flat') {
      parapet(mold, x, z, down(top - 0.02), down(top + 0.02), down(top - 0.75));
      continue;
    }
    const middle = (x[0] + x[1]) / 2;
    const ridge = top - 1.32;
    mold.quad([x[0], down(top), z[1]], [x[1], down(top), z[1]], [middle, down(ridge + 0.08), z[1]], [middle, down(ridge + 0.08), z[1]], [0, 0, 1], WALL.plain);
    mold.quad([x[1], down(top), z[0]], [x[0], down(top), z[0]], [middle, down(ridge + 0.08), z[0]], [middle, down(ridge + 0.08), z[0]], [0, 0, -1], WALL.plain);
    const [a, b, near, far] = [Math.max(-0.5, x[0] - 0.004), x[1] + 0.004, z[1] + 0.03, z[0] - 0.02];
    mold.facet([a, down(top + 0.03), far], [a, down(top + 0.03), near], [middle, down(ridge), near], [middle, down(ridge), far], WALL.tiles);
    mold.facet([b, down(top + 0.03), near], [b, down(top + 0.03), far], [middle, down(ridge), far], [middle, down(ridge), near], WALL.tiles);
    mold.facet([a, down(top + 0.15), near], [middle, down(ridge + 0.12), near], [middle, down(ridge), near], [a, down(top + 0.03), near], WALL.eaves);
    mold.facet([middle, down(ridge + 0.12), near], [b, down(top + 0.15), near], [b, down(top + 0.03), near], [middle, down(ridge), near], WALL.eaves);
  }
  plinth(mold, [-0.492, 0.492], [-0.42, 0.46]);
  entrance(mold, 0.472, 2.8, 0.235);
  return mold.build();
}
