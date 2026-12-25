import type { BufferGeometry } from 'three';
import { BOW, CHINE, deckAt, deckHeight, hullHalf, skinAt, STERN, type Point } from './hull.ts';
import { Joinery } from './joinery.ts';

/** What the surfaces of the boat are made of. The number travels to the shader with every vertex. */
export const MADE_OF = {
  side: 0, deck: 1, bottom: 2, trim: 3, hide: 4, chrome: 5, glass: 6, lamp: 7, gauge: 8, red: 9, green: 10, coat: 11, skin: 12, cloth: 13, boot: 14,
  trousers: 15, knit: 16, rubber: 17, floor: 18, transom: 19, ivory: 20,
} as const;

/** The masthead lantern, the searchlight on the foredeck and the wheel. */
export const LANTERN: Point = [0.8, 1.72, -3.5];
export const HEADLIGHT: Point = [0, deckHeight(0, 2.62) + 0.17, 2.62];
export const WHEEL: Point = [-0.42, 0.74, 1.06];
/** Lamps below the stern that light the water. */
export const SUNKEN: readonly [Point, Point] = [[0.66, -0.3, STERN - 0.12], [-0.66, -0.3, STERN - 0.12]];

const span = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

/** The well for the people: a long rectangle with round corners. */
const WELL = { middle: 0.24, half: 1.46, wide: 0.88, round: 6 } as const;
const wellHalf = (z: number) => {
  const u = Math.abs(z - WELL.middle) / WELL.half;
  return u >= 1 ? 0 : WELL.wide * (1 - u ** WELL.round) ** (1 / WELL.round);
};
const around = (steps: number, grow = 0): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * 2 * Math.PI;
    const power = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / WELL.round);
    const [x, z] = [(WELL.wide + grow) * power(Math.cos(angle)), WELL.middle + (WELL.half + grow) * power(Math.sin(angle))];
    return [x, deckHeight(x, z), z];
  });

/** The panes are drawn after everything else, because one looks through them. */
export function buildPanes(): BufferGeometry {
  const panes = new Joinery();
  windscreen(panes, true);
  return panes.build();
}

/** What the person at the wheel has on the head. */
export type Hat = 'cap' | 'straw';

/** An open runabout of eight metres in varnished mahogany, with someone at the wheel. */
export function buildRunabout(hat: Hat): BufferGeometry {
  const boat = new Joinery();
  hull(boat);
  deck(boat);
  well(boat);
  windscreen(boat, false);
  fittings(boat);
  person(boat, hat);
  return boat.build();
}

function hull(boat: Joinery): void {
  // Stations stand closer together where the bow turns.
  const stations = span(0, 1, 56).map((t) => 1 - (1 - t) ** 1.25);
  boat.both((side) => {
    const skin = (from: number, to: number, steps: number, part: number) => {
      const levels = span(from, to, steps);
      const rows = stations.map((t) => levels.map((v): Point => {
        const [x, y, z] = skinAt(t, v);
        return [side * x, y, z];
      }));
      boat.skin(rows, part, { turned: side > 0, place: (r, c) => [stations[r] ?? 0, levels[c] ?? 0] });
    };
    skin(0, CHINE, 8, MADE_OF.bottom);
    skin(CHINE, 1, 14, MADE_OF.side);

    const along = (v: number, out: number, lift: number, from: number, to: number): Point[] =>
      span(from, to, 60).map((t) => {
        const [x, y, z] = skinAt(t, v);
        return [side * (x + out), y + lift, z];
      });
    boat.tube(along(1, 0.008, -0.022, 0, 1), 0.027, MADE_OF.chrome, 8);
    boat.tube(along(0.955, 0.006, -0.03, 0.02, 0.985), 0.011, MADE_OF.ivory, 6);
    boat.tube(along(CHINE, 0.004, 0.004, 0.06, 0.94), (s) => 0.02 * Math.min(1, (1 - s) * 8 + 0.2), MADE_OF.trim, 6);
    // Gills for the engine room.
    for (const i of [0, 1, 2, 3, 4]) {
      const t = 0.17 + i * 0.016;
      boat.tube([0.72, 0.78, 0.84].map((v): Point => { const [x, y, z] = skinAt(t + (v - 0.78) * 0.1, v); return [side * (x + 0.006), y, z]; }), 0.009, MADE_OF.chrome, 6);
    }
  });
  // The transom is a little rounded; its lower edge follows the vee of the bottom, its upper edge the crown of the deck.
  const across = span(-1, 1, 28);
  const transom = across.map((s) => span(0, 1, 12).map((k): Point => {
    const v = CHINE * Math.abs(s) + (1 - CHINE * Math.abs(s)) * k;
    const [half, y, z] = skinAt(0, v);
    const x = v < CHINE ? skinAt(0, CHINE * Math.abs(s))[0] : Math.abs(s) * half;
    return [Math.sign(s) * x, y + (deckHeight(x, STERN) - deckAt(STERN).up) * k, z - 0.11 * (1 - s * s) * Math.min(1, v * 2)];
  }));
  boat.skin(transom, MADE_OF.transom, { turned: true, place: (r, c) => { const p = transom[r]?.[c] ?? [0, 0, 0]; return [p[0], p[1]]; } });
  // Chrome on the stem, where the water is cut.
  boat.tube(span(0.1, 1, 22).map((v): Point => { const [, y, z] = skinAt(1, v); return [0, y, z + 0.004]; }), (s) => 0.014 + 0.014 * s, MADE_OF.chrome, 8);
  boat.both((side) => {
    boat.skin(
      span(0.935, 1, 6).map((t) => span(0.45, 1, 8).map((v): Point => { const [x, y, z] = skinAt(Math.max(t, 0.935 + 0.05 * (1 - v)), v); return [side * (x + 0.005), y, z]; })),
      MADE_OF.chrome, { turned: side > 0 },
    );
  });
}

function deck(boat: Joinery): void {
  const [aft, fore] = [skinAt(0, 1)[2], BOW - 0.01];
  const [back, front] = [WELL.middle - WELL.half, WELL.middle + WELL.half];
  // Rows crowd at the round ends of the well.
  const rounded = Array.from({ length: 37 }, (_, i) => WELL.middle - WELL.half * Math.cos((i / 36) * Math.PI));
  boat.both((side) => {
    for (const places of [span(aft - 0.0, back, 16), rounded, span(front, fore, 30)]) {
      const rows = places.map((z) => {
        const { half } = deckAt(z);
        const inner = Math.min(wellHalf(z), half);
        // At the stern the deck follows the round of the transom.
        return span(0, 1, 8).map((s): Point => {
          const x = inner + (half - inner) * s;
          return [side * x, deckHeight(x, z), z - (z === aft ? 0.11 * (1 - (x / half) ** 2) : 0)];
        });
      });
      boat.skin(rows, MADE_OF.deck, {
        turned: side < 0,
        place: (r, c) => { const p = rows[r]?.[c] ?? [0, 0, 0]; return [p[0], deckAt(p[2]).half - Math.abs(p[0])]; },
      });
    }
  });
}

function well(boat: Joinery): void {
  const { trim, hide, chrome, floor, gauge, ivory, rubber } = MADE_OF;
  const FLOOR = 0.06;
  const rim = around(96);
  /** The bow narrows before the well ends. */
  const inside = ([x, y, z]: Point): Point => [Math.sign(x) * Math.min(Math.abs(x), hullHalf(z, y) - 0.04), y, z];
  const lining = (from: number, to: number, part: number) =>
    boat.skin(rim.map(([x, y, z]) => span(from, to, 5).map((d): Point => inside([x * (1 - d * 0.03), y + (FLOOR - y) * d, z + (WELL.middle - z) * d * 0.02]))), part, { turned: false, place: (r, c) => [r / 96, c / 2.5] });
  lining(0, 0.2, trim);
  lining(0.2, 1, hide);
  boat.tube(around(96, 0.012).map(([x, y, z]): Point => [x, y + 0.012, z]), 0.026, trim, 8, false);
  boat.tube(around(96, 0.04).map(([x, y, z]): Point => [x, y + 0.006, z]), 0.009, chrome, 6, false);
  boat.skin(span(-1, 1, 20).map((u) => { const z = WELL.middle + WELL.half * Math.sin((u * Math.PI) / 2); return span(-1, 1, 8).map((s): Point => inside([s * wellHalf(z) * 0.98, FLOOR, z])); }), floor);

  // Two benches with bolsters. The front one is split, so that the person at the wheel has a seat of their own.
  const lean = (y0: number) => ([x, y, z]: Point): Point => [x, y, z - (y - y0) * 0.24];
  for (const [x, w] of [[-0.41, 0.35], [0.41, 0.35]] as const) {
    boat.pad([x, 0.3, 0.36], [w, 0.11, 0.3], 5, hide);
    boat.pad([x, 0.56, 0.02], [w, 0.24, 0.085], 5, hide, lean(0.4));
    boat.pad([x, 0.8, -0.035], [w, 0.05, 0.075], 3, ivory);
    boat.pad([x, 0.14, 0.34], [w - 0.03, 0.1, 0.26], 8, trim, undefined, 8);
  }
  boat.pad([0, 0.3, -0.68], [0.78, 0.11, 0.3], 6, hide, undefined, 18);
  boat.pad([0, 0.56, -1.0], [0.79, 0.24, 0.085], 6, hide, lean(0.4), 18);
  boat.pad([0, 0.14, -0.72], [0.76, 0.1, 0.28], 8, trim, undefined, 8);

  // Dashboard with five round instruments, throttle and a small mirror.
  boat.pad([0, 0.69, 1.5], [0.81, 0.15, 0.14], 7, trim, undefined, 14);
  for (const [i, x] of [-0.68, -0.55, -0.42, -0.29, -0.16].entries()) {
    const r = i === 2 ? 0.066 : 0.048;
    boat.disc([x, 0.735, 1.352], [0, 0.12, -1], r, gauge, i);
    const ring = Array.from({ length: 21 }, (_, k): Point => { const a = (k / 20) * 2 * Math.PI; return [x + Math.cos(a) * r, 0.735 + Math.sin(a) * r, 1.348 + Math.sin(a) * r * 0.12]; });
    boat.tube(ring, 0.008, chrome, 6, false);
  }
  boat.tube([[-0.06, 0.62, 1.34], [-0.05, 0.7, 1.24], [-0.05, 0.76, 1.2]], 0.011, chrome, 6).ball([-0.05, 0.775, 1.195], 0.028, ivory, 6);
  boat.tube([[-0.42, 0.66, 1.4], WHEEL], 0.022, chrome, 8);
  boat.pad([0.42, 0.72, 1.36], [0.24, 0.065, 0.012], 8, rubber, undefined, 6);

  // Sun pads over the engine, with a bolster and rails to hold on to.
  const onDeck = ([x, y, z]: Point): Point => [x * (0.94 + 0.06 * Math.min(1, (z - STERN) / 2)), y + deckHeight(x, z), z];
  boat.both((side) => {
    boat.pad([side * 0.405, 0.07, -2.42], [0.39, 0.075, 0.83], 7, hide, onDeck, 20);
    boat.tube([[0.93, 0.0, -1.62], [0.94, 0.085, -1.7], [0.94, 0.1, -2.4], [0.92, 0.09, -3.1], [0.91, 0.0, -3.18]].map(([x = 0, y = 0, z = 0]): Point => [side * x, deckAt(z).up + 0.02 + y, z]), 0.013, chrome, 8);
  });
  boat.pad([0, 0.14, -1.55], [0.78, 0.085, 0.1], 3, ivory, onDeck, 14);
}

function windscreen(boat: Joinery, panes: boolean): void {
  const { chrome, glass } = MADE_OF;
  const foot = (s: number): Point => {
    const [x, z] = [s * 0.99, 2.12 - 0.82 * Math.abs(s) ** 2.4];
    return [x, deckHeight(x, z) + 0.012, z];
  };
  const head = (s: number): Point => {
    const [x, y, z] = foot(s);
    const tall = 0.4 * (1 - 0.42 * Math.abs(s) ** 4);
    return [x * 0.955, y + tall, z - tall * 0.78];
  };
  const steps = span(-1, 1, 40);
  if (panes) {
    boat.skin([steps.map(foot), steps.map((s) => foot(s).map((value, i) => (value + (head(s)[i] ?? 0)) / 2) as Point), steps.map(head)], glass, { turned: true });
    return;
  }
  boat.tube(steps.map(foot), 0.015, chrome, 8);
  boat.tube(steps.map(head), 0.013, chrome, 8);
  for (const s of [-1, -0.36, 0.36, 1]) boat.tube([foot(s), head(s)], 0.011, chrome, 8);
}

function fittings(boat: Joinery): void {
  const { chrome, lamp, red, green, rubber, trim, cloth } = MADE_OF;
  const top = (x: number, z: number, lift = 0): Point => [x, deckHeight(x, z) + lift, z];

  // Bow light: a chrome drop with a red eye to port and a green one to starboard.
  boat.pad(top(0, 3.62, 0.035), [0.045, 0.05, 0.17], 2.2, chrome);
  boat.pad(top(0.036, 3.68, 0.05), [0.022, 0.024, 0.05], 2, red, undefined, 8);
  boat.pad(top(-0.036, 3.68, 0.05), [0.022, 0.024, 0.05], 2, green, undefined, 8);

  // Searchlight.
  const [, y, z] = HEADLIGHT;
  boat.tube([top(0, z - 0.02), [0, y - 0.08, z - 0.02]], (s) => 0.034 - 0.018 * s, chrome, 10);
  boat.pad([0, y, z - 0.03], [0.105, 0.105, 0.12], 2.1, chrome, ([a, b, c]) => [a, b, Math.min(c, z + 0.055)], 14);
  boat.disc([0, y, z + 0.058], [0, 0, 1], 0.088, lamp);

  // A pair of horns.
  for (const [x, long] of [[0.26, 0.36], [0.35, 0.28]] as const) {
    boat.tube(span(0, 1, 10).map((s): Point => top(x, 2.42 + s * long, 0.06)), (s) => 0.014 + 0.036 * s ** 3, chrome, 12);
    boat.disc(top(x, 2.42 + long + 0.002, 0.06), [0, 0, 1], 0.042, rubber);
  }
  for (const [x, at] of [[0.16, 3.2], [-0.16, 3.2], [0.86, -3.42], [-0.86, -3.42], [1.1, 0.9], [-1.1, 0.9]] as const) {
    const [cx, cy, cz] = top(x, at);
    boat.tube([-0.12, -0.08, 0, 0.08, 0.12].map((d): Point => [cx, cy + 0.052 + (Math.abs(d) / 0.12) ** 2 * 0.012, cz + d]), (s) => 0.013 - 0.007 * Math.abs(s * 2 - 1) ** 2, chrome, 8);
    for (const d of [-0.035, 0.035]) boat.tube([[cx, cy, cz + d], [cx, cy + 0.05, cz + d]], 0.011, chrome, 6);
  }
  for (const [x, at] of [[0.62, 2.35], [-0.95, -1.36]] as const) boat.pad(top(x, at, 0.004), [0.04, 0.012, 0.04], 3, chrome, undefined, 8);

  // Exhausts, the lantern on its pole, the staff with a pennant.
  boat.both((side) => {
    boat.tube([[side * 0.5, 0.13, STERN + 0.1], [side * 0.5, 0.12, STERN - 0.1]], 0.05, chrome, 14, false);
    boat.disc([side * 0.5, 0.121, STERN - 0.07], [0, 0, -1], 0.046, rubber);
  });
  const [lx, ly, lz] = LANTERN;
  boat.tube([top(lx, lz), [lx, ly - 0.07, lz]], (s) => 0.017 - 0.005 * s, chrome, 8);
  boat.pad([lx, ly, lz], [0.062, 0.075, 0.062], 2.6, lamp).pad([lx, ly + 0.085, lz], [0.05, 0.018, 0.05], 2.4, chrome, undefined, 8).pad([lx, ly - 0.075, lz], [0.045, 0.016, 0.045], 2.4, chrome, undefined, 8);
  boat.tube([top(-0.62, -3.62), [-0.64, 1.62, -3.86]], (s) => 0.015 - 0.006 * s, trim, 8).ball([-0.64, 1.635, -3.862], 0.022, chrome, 6);
  boat.skin(span(0, 1, 16).map((s) => [0, 0.5, 1].map((k): Point => [-0.64, 1.59 - k * 0.27 * (1 - s) - s * 0.12, -3.86 - s * 0.62 + k * 0.035 * (1 - s)])), cloth, { place: (r, c) => [r / 16, c / 2] });
}

/** Someone seated, both hands on the wheel, a scarf loose in the wind. */
function person(boat: Joinery, hat: Hat): void {
  const { coat, skin, cloth, boot, trousers, knit } = MADE_OF;
  const [x, z, low] = [WHEEL[0], 0.3, -0.42];
  const body = (rows: readonly (readonly [y: number, width: number, depth: number, lean: number])[], part: number, sides = 22) =>
    boat.skin(
      rows.map(([y, w, d, lean]) => Array.from({ length: sides + 1 }, (_, i): Point => {
        const a = (i / sides) * 2 * Math.PI;
        return [x + Math.sin(a) * w, y + low, z + lean + Math.cos(a) * d];
      })),
      part, { turned: true, ring: true },
    );
  body([[0.82, 0.16, 0.13, 0.0], [0.86, 0.2, 0.16, 0.0], [1.0, 0.188, 0.142, 0], [1.1, 0.182, 0.138, 0.004], [1.24, 0.2, 0.146, 0.012], [1.36, 0.216, 0.146, 0.02], [1.44, 0.214, 0.134, 0.03], [1.5, 0.176, 0.114, 0.038], [1.54, 0.118, 0.098, 0.044], [1.57, 0.08, 0.085, 0.046]], coat);
  body([[1.49, 0.13, 0.115, 0.034], [1.6, 0.112, 0.112, 0.028], [1.605, 0.1, 0.1, 0.032]], coat);
  body([[1.52, 0.09, 0.09, 0.05], [1.545, 0.118, 0.122, 0.055], [1.585, 0.118, 0.124, 0.06], [1.62, 0.08, 0.085, 0.062]], cloth);
  body([[1.58, 0.05, 0.055, 0.06], [1.63, 0.062, 0.078, 0.078], [1.67, 0.073, 0.094, 0.08], [1.72, 0.079, 0.1, 0.077], [1.78, 0.08, 0.101, 0.072], [1.84, 0.074, 0.094, 0.066]], skin);
  boat.pad([x, 1.715 + low, z + 0.182], [0.013, 0.02, 0.018], 2, skin, undefined, 6);
  body([[1.62, 0.058, 0.046, 0.008], [1.68, 0.083, 0.07, 0.022], [1.77, 0.087, 0.085, 0.04]], boot);
  if (hat === 'cap') body([[1.752, 0.09, 0.11, 0.066], [1.76, 0.099, 0.12, 0.066], [1.806, 0.1, 0.121, 0.064], [1.816, 0.091, 0.111, 0.062], [1.87, 0.079, 0.098, 0.054], [1.915, 0.052, 0.066, 0.046], [1.935, 0.018, 0.022, 0.043], [1.937, 0.0, 0.0, 0.043]], knit, 26);
  else {
    body([[1.768, 0.086, 0.108, 0.066], [1.774, 0.2, 0.222, 0.066], [1.784, 0.203, 0.225, 0.066], [1.796, 0.15, 0.17, 0.064], [1.8, 0.096, 0.117, 0.064]], knit, 34);
    body([[1.798, 0.096, 0.117, 0.064], [1.868, 0.088, 0.108, 0.06], [1.896, 0.074, 0.093, 0.058], [1.902, 0.05, 0.062, 0.058], [1.892, 0.0, 0.0, 0.058]], knit, 34);
  }
  boat.both((side) => {
    const [shoulder, elbow, hand]: [Point, Point, Point] = [[x + side * 0.19, 1.43 + low, z + 0.03], [x + side * 0.265, 1.17 + low, z + 0.22], [x + side * 0.165, 1.2 + low, z + 0.68]];
    const bent = span(0, 1, 12).map((s): Point => [0, 1, 2].map((i) => (1 - s) ** 2 * (shoulder[i] ?? 0) + 2 * s * (1 - s) * ((elbow[i] ?? 0) * 1.16 - ((shoulder[i] ?? 0) + (hand[i] ?? 0)) * 0.08) + s * s * (hand[i] ?? 0)) as Point);
    boat.tube(bent, (s) => 0.07 - 0.026 * s, coat, 12);
    boat.pad(hand, [0.038, 0.045, 0.05], 2.4, boot, undefined, 8);
    boat.tube([[x + side * 0.1, 0.43, z + 0.02], [x + side * 0.12, 0.47, z + 0.38], [x + side * 0.12, 0.43, z + 0.5]], 0.082, trousers, 12);
    boat.tube([[x + side * 0.12, 0.42, z + 0.49], [x + side * 0.12, 0.14, z + 0.6]], 0.056, trousers, 10);
    boat.pad([x + side * 0.12, 0.11, z + 0.66], [0.05, 0.045, 0.12], 3, boot, undefined, 8);
  });
  boat.skin(span(0, 1, 12).map((s) => [0, 1].map((k): Point => [x - 0.05 + k * 0.03, 1.6 + low - k * (0.12 - 0.03 * s) - s * 0.07, z - 0.05 - s * 0.62])), cloth, { place: (r, c) => [r / 12 + 2, c] });
}

/** The wheel, around its own axis, which points at the person. */
export function buildWheel(): BufferGeometry {
  const wheel = new Joinery();
  const at = (angle: number, r: number, z = 0): Point => [Math.sin(angle) * r, Math.cos(angle) * r, z];
  wheel.tube(span(0, 1, 40).map((s) => at(s * 2 * Math.PI, 0.2)), 0.015, MADE_OF.ivory, 10, false);
  for (const s of [0, 1, 2]) wheel.tube([at((s / 3) * 2 * Math.PI, 0.03, 0.03), at((s / 3) * 2 * Math.PI, 0.2)], 0.009, MADE_OF.chrome, 8);
  wheel.pad([0, 0, 0.025], [0.042, 0.042, 0.03], 2.4, MADE_OF.chrome, undefined, 10);
  return wheel.build();
}
