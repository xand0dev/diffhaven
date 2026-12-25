import type { BufferGeometry } from 'three';
import { createRandom } from '../../../domain/random.ts';
import type { CityLayout } from '../../../domain/types.ts';
import type { Layer } from '../harbour/layer.ts';
import { Mold } from '../harbour/mold.ts';
import { createCopies, type Placement } from '../harbour/props.ts';
import { bar } from '../harbour/shapes.ts';
import { createGulls, createTraffic, crewed, FERRIES, steamer, type Round, type Traffic } from '../harbour/traffic.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { WARE } from './shapes.ts';
import type { Wares } from './wares.ts';

type Point = readonly [x: number, y: number, z: number];

/** Yachts for an afternoon: some between the quays and the way of the ferries, some far out. */
const SAILS: readonly Round[] = [
  { out: [118, 112], from: 0.55, pace: 2.6, heel: -0.2, tint: 0.06 }, { out: [138, 126], from: 1.72, pace: 2.2, heel: -0.16, tint: 0.45 },
  { out: [126, 134], from: 2.9, pace: 2.9, heel: -0.22, tint: 0.9 }, { out: [330, 300], from: -0.95, pace: 2.8, heel: -0.18, tint: 0.3 },
  { out: [360, 390], from: -2.35, pace: 2.5, heel: -0.15, tint: 0.06 }, { out: [450, 430], from: 0.2, pace: 2.7, heel: -0.2, tint: 0.7 },
  { out: [300, 420], from: 1.35, pace: 2.4, heel: -0.17, tint: 0.55 }, { out: [520, 380], from: 2.4, pace: 2.6, heel: -0.2, tint: 0.18 },
];

/** What the sea brings into the picture. It stands for no file. */
export function createBay(layout: CityLayout, { material }: Wares, shared: SunUniforms): Traffic {
  const ferries = createCopies(steamer(WARE.paint).build(), material, crewed(FERRIES));
  const sails = createCopies(sloop(), material, crewed(SAILS));
  const traffic = createTraffic(layout, [{ ships: ferries, rounds: FERRIES }, { ships: sails, rounds: SAILS }], createGulls(layout, shared, DAYLIGHT));
  const rocks = createCopies(stacks(), material, [stacksOf(layout)]);
  traffic.object.add(rocks.object);
  return { ...traffic, dispose: () => [rocks, traffic].forEach((part: Layer) => part.dispose()) };
}

/** Outside the way of the ferries, in a row that shows its long side to the city. */
function stacksOf({ bounds }: CityLayout): Placement {
  const [x, z] = [bounds.maxX + 205, bounds.minZ - 40];
  return { x, y: 0, z, turn: Math.atan2(x - (bounds.minX + bounds.maxX) / 2, z - (bounds.minZ + bounds.maxZ) / 2) + Math.PI };
}

/** Edge of a column of basalt. */
const EDGE = 0.82;
const ROCKS = [
  { x: 0, z: 0, r: 15, h: 35 }, { x: 29, z: 6, r: 10, h: 22 }, { x: 49, z: -3, r: 5.6, h: 16 },
  { x: -23, z: 6, r: 7.5, h: 6.5 }, { x: 13, z: 17, r: 5, h: 3.6 }, { x: 66, z: 6, r: 4.2, h: 5 },
] as const;

/** The rocks that the Cyclops threw after Odysseus: basalt that cooled into six-sided columns, one beside the other. */
function stacks(): BufferGeometry {
  const random = createRandom(0xac1);
  const mold = new Mold();
  const tops = new Map<string, number>();
  const middle = (q: number, r: number): readonly [number, number] => [EDGE * Math.sqrt(3) * (q + r / 2), EDGE * 1.5 * r];
  for (let r = -16; r <= 22; r++) {
    for (let q = -34; q <= 62; q++) {
      const [x, z] = middle(q, r);
      let top = 0;
      for (const rock of ROCKS) {
        const [dx, dz] = [x - rock.x, (z - rock.z) * 1.2];
        const around = Math.atan2(dz, dx);
        const away = Math.hypot(dx, dz) / (rock.r * (1 + 0.17 * Math.sin(around * 3 + rock.x)));
        // Steep below, broken towards the top, where slabs have come off.
        const slab = 1 - 0.16 * (Math.sin(around * 2 + rock.h) + Math.sin(x * 0.42 + z * 0.3)) * away;
        if (away < 1) top = Math.max(top, rock.h * slab * (1 - away ** 2.2) ** 0.8);
      }
      if (top > 0) tops.set(`${q},${r}`, Math.max(0.4, top + (random() - 0.5) * 1.5));
    }
  }
  for (const [name, top] of tops) {
    const [q = 0, r = 0] = name.split(',').map(Number);
    const [x, z] = middle(q, r);
    const corner = (i: number, y: number): Point => {
      const a = ((i % 6) * Math.PI) / 3 - Math.PI / 6;
      return [x + Math.cos(a) * EDGE * 0.97, y, z + Math.sin(a) * EDGE * 0.97];
    };
    const shade = random();
    ([[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const).forEach(([dq, dr], i) => {
      const beside = tops.get(`${q + dq},${r + dr}`) ?? -3;
      if (beside < top) mold.skin([[corner(i, beside), corner(i + 1, beside)], [corner(i, top), corner(i + 1, top)]], WARE.lava, shade);
    });
    for (const i of [0, 3]) mold.skin([[corner(i, top), corner(i + 3, top)], [corner(i + 5, top), corner(i + 4, top)]], WARE.lava, shade);
  }
  return mold.build();
}

/** Nine metres of yacht under sail. The bow is at +z, and the wind comes from -x. */
function sloop(): BufferGeometry {
  const mold = new Mold();
  const at = (t: number, v: number, side: number): Point => {
    const bow = Math.max(0, (t - 0.4) / 0.6);
    const beam = 1.5 * (0.74 + 0.26 * Math.min(1, t / 0.4)) * (1 - bow ** 2.2);
    return [side * beam * (1 - (1 - v) ** 2.4) ** 0.7, -0.5 + (1.5 + 0.34 * bow ** 1.5) * v, -4.4 + 8.8 * t + bow ** 4 * v * 0.7];
  };
  const along = Array.from({ length: 17 }, (_, i) => i / 16);
  for (const side of [1, -1]) {
    for (const [from, to, part] of [[0, 0.44, WARE.signal], [0.44, 0.88, WARE.paint], [0.88, 1, WARE.signal]] as const) {
      mold.skin(along.map((t) => {
        const row = [0, 1, 2].map((j) => at(t, from + ((to - from) * j) / 2, side));
        return side > 0 ? row.reverse() : row;
      }), part);
    }
  }
  mold.skin(along.map((t) => [at(t, 0.95, 1), at(t, 0.95, -1)]), WARE.wood);
  mold.skin([[at(0, 1, -1), at(0, 1, 1)], [at(0, 0, -1), at(0, 0, 1)]], WARE.paint);
  mold.box([-0.72, 0.72], [0.9, 1.36], [-0.9, 1.7], WARE.paint).box([-0.74, 0.74], [1.06, 1.22], [-0.7, 1.4], WARE.glass);
  bar(mold, [0, 0.9, 0.7], [0, 12.4, 0.4], 0.06, WARE.metal, 6);
  bar(mold, [0, 1.95, 0.7], [0.75, 1.9, -3.7], 0.05, WARE.metal, 5);
  for (const foot of [[0, 1.3, 4.9], [0, 1, -4.4], [1.35, 1, 0.2], [-1.35, 1, 0.2]] as const) bar(mold, [0, 12.2, 0.4], foot, 0.014, WARE.metal, 3);
  bar(mold, [0.15, 1.15, -2.9], [0.4, 1.95, -2.4], 0.16, WARE.linen, 6);
  /** A triangle of cloth between its three corners, filled by the wind. */
  const sail = ([tack, head, clew]: readonly [Point, Point, Point], belly: number, part: number) => mold.skin(
    Array.from({ length: 11 }, (_, j) => {
      const v = j / 10;
      return Array.from({ length: 7 }, (_, i): Point => {
        const u = i / 6;
        const mix = (k: 0 | 1 | 2) => tack[k] + (head[k] - tack[k]) * v + (clew[k] - tack[k]) * u * (1 - v);
        const round = 0.42 * Math.sin(Math.PI * v) * u;
        return [mix(0) + belly * Math.sin(Math.PI * u ** 0.75) * (1 - v) ** 0.7, mix(1), mix(2) - round];
      });
    }), part);
  sail([[0, 2.05, 0.6], [0, 12.1, 0.35], [0.74, 2, -3.6]], 0.5, WARE.cloth);
  sail([[0, 1.5, 4.7], [0, 11, 0.55], [0.85, 1.75, 0.2]], 0.55, WARE.awn);
  return mold.build();
}
