/** Point in the frame of the boat: x to port, y up from the water line, z ahead. */
export type Point = [x: number, y: number, z: number];

export const STERN = -3.95;
export const BOW = 4.15;
/** How far the hull reaches below the water, in metres. */
export const DRAUGHT = 0.36;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A curve through points at given places, without corners. */
const curve = (...points: readonly (readonly [at: number, value: number])[]) => (x: number): number => {
  const i = Math.max(0, Math.min(points.length - 2, points.findIndex(([at]) => at > x) - 1 >= 0 ? points.findIndex(([at]) => at > x) - 1 : x <= (points[0]?.[0] ?? 0) ? 0 : points.length - 2));
  const at = (j: number) => points[Math.max(0, Math.min(points.length - 1, j))] ?? [0, 0];
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const width = x2 - x1 || 1;
  const t = Math.min(1, Math.max(0, (x - x1) / width));
  const [m1, m2] = [((y2 - y0) / (x2 - x0 || 1)) * width, ((y3 - y1) / (x3 - x1 || 1)) * width];
  return (2 * t ** 3 - 3 * t ** 2 + 1) * y1 + (t ** 3 - 2 * t ** 2 + t) * m1 + (3 * t ** 2 - 2 * t ** 3) * y2 + (t ** 3 - t ** 2) * m2;
};

/** Lines of a runabout. `t` runs from the stern to the bow: long foredeck, flared bow, sides that lean in towards the stern. */
const sheerHalf = curve([0, 0.96], [0.2, 1.13], [0.45, 1.23], [0.65, 1.14], [0.82, 0.8], [0.93, 0.4], [1, 0.015]);
const sheerUp = curve([0, 0.6], [0.25, 0.655], [0.5, 0.75], [0.75, 0.91], [1, 1.12]);
const chineHalf = curve([0, 1.05], [0.25, 1.1], [0.5, 1.04], [0.7, 0.8], [0.85, 0.44], [1, 0.012]);
const chineUp = curve([0, -0.02], [0.4, 0.0], [0.65, 0.1], [0.85, 0.32], [1, 0.62]);
const keelDown = curve([0, -0.3], [0.4, -DRAUGHT], [0.7, -0.33], [0.88, -0.12], [1, 0.3]);
/** Bulge of the side between chine and sheer: round near the stern, hollow under the bow. */
const bulge = curve([0, 0.075], [0.35, 0.07], [0.6, 0.0], [0.8, -0.085], [1, -0.004]);
/** The stem is raked and curved, the transom leans a little. */
const stemAt = curve([0, 3.02], [0.4, 3.62], [0.7, 3.98], [1, BOW]);
const transomAt = (v: number) => STERN + 0.2 * v ** 1.6;

/** Share of the way from keel to sheer at which the bottom meets the side. */
export const CHINE = 0.4;

/** Skin of the hull on the port side. `v` runs from the keel to the sheer. */
export function skinAt(t: number, v: number): Point {
  const z = mix(transomAt(v), stemAt(v), t);
  if (v <= CHINE) {
    const s = v / CHINE;
    // The bottom is a shallow vee that sharpens towards the bow.
    return [chineHalf(t) * s, mix(keelDown(t), chineUp(t), s ** mix(1.05, 1.5, smooth(0.5, 1, t))), z];
  }
  const s = (v - CHINE) / (1 - CHINE);
  return [mix(chineHalf(t), sheerHalf(t), s) + bulge(t) * 4 * s * (1 - s), mix(chineUp(t), sheerUp(t), s), z];
}

/** Half width of the deck, its height at the edge, and `t`, for a place along the boat. */
export function deckAt(z: number): { half: number; up: number; t: number } {
  const t = Math.min(1, Math.max(0, (z - transomAt(1)) / (stemAt(1) - transomAt(1))));
  return { half: sheerHalf(t), up: sheerUp(t), t };
}

/** The deck is higher in the middle, so that water runs off. */
export function deckHeight(x: number, z: number): number {
  const { half, up } = deckAt(z);
  return up + 0.075 * Math.min(1, half) * (1 - Math.min(1, Math.abs(x) / Math.max(half, 0.02)) ** 2);
}

const SAMPLES = 24;

/** Half width at the chine, height of the chine and of the keel, for places from stern to bow. */
const lines = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const z = mix(STERN, BOW, i / SAMPLES);
  const share = (v: number) => (z - transomAt(v)) / (stemAt(v) - transomAt(v));
  const [chine, keel] = [share(CHINE), Math.min(1, share(0))];
  return chine > 1 ? [0, 1, 0.9] : [chineHalf(Math.max(0, chine)), chineUp(Math.max(0, chine)), keelDown(Math.max(0, keel))];
});

/** Half width of the hull at a height in its own frame, up to the chine: whatever is built into it must be narrower. */
export function hullHalf(z: number, y: number): number {
  const at = Math.min(SAMPLES - 1e-6, Math.max(0, ((z - STERN) / (BOW - STERN)) * SAMPLES));
  const [here, next] = [lines[Math.floor(at)] ?? [], lines[Math.floor(at) + 1] ?? []];
  const [chine, up, keel] = [0, 1, 2].map((i) => mix(here[i] ?? 0, next[i] ?? 0, at % 1)) as Point;
  return chine * Math.min(1, Math.max(0, (y - keel) / Math.max(up - keel, 0.05)));
}

const f = (value: number) => value.toFixed(4);

/**
 * `float hullHalf(float z, float y)`: half width of the hull at a height in its own frame, zero outside.
 * `float halfBeam(float z)`: the same where it meets quiet water.
 */
export const hullShader = /* glsl */ `
  const float HULL_STERN = ${f(STERN)};
  const float HULL_BOW = ${f(BOW)};
  const vec3 LINES[${SAMPLES + 1}] = vec3[${SAMPLES + 1}](${lines.map((line) => `vec3(${line.map(f).join(', ')})`).join(', ')});
  float hullHalf(float z, float y) {
    float at = (z - HULL_STERN) / (HULL_BOW - HULL_STERN) * ${SAMPLES}.0;
    if (at < 0.0 || at >= ${SAMPLES}.0) return 0.0;
    int i = int(at);
    vec3 here = mix(LINES[i], LINES[i + 1], at - float(i));
    return here.x * clamp((y - here.z) / max(here.y - here.z, 0.05), 0.0, 1.0);
  }
  float halfBeam(float z) { return hullHalf(z, 0.03); }
`;
