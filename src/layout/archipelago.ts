import { comparePaths } from '../domain/paths.ts';
import { unit } from '../domain/random.ts';
import type { Rect } from '../domain/types.ts';
import type { IslandPlan } from './island.ts';
import { BRIDGE_WIDTH, CHANNEL, ISLAND_MARGIN } from './metrics.ts';

export interface PlacedIsland {
  readonly plan: IslandPlan;
  readonly rect: Rect;
}

export interface PlacedBridge {
  readonly from: number;
  readonly to: number;
  readonly axis: 'x' | 'z';
  /** Position across the channel: z for an x-axis bridge, x for a z-axis bridge. */
  readonly at: number;
  readonly start: number;
  readonly end: number;
}

const CORNER = 14;
const MIN_OVERLAP = 2 * CORNER;
const MAX_SPAN = 46;

export const overlaps = (a: Rect, b: Rect, margin = 0): boolean =>
  a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;

export function bridgeRect(bridge: Omit<PlacedBridge, 'from' | 'to'>): Rect {
  const half = BRIDGE_WIDTH / 2;
  return bridge.axis === 'x'
    ? { minX: bridge.start, maxX: bridge.end, minZ: bridge.at - half, maxZ: bridge.at + half }
    : { minX: bridge.at - half, maxX: bridge.at + half, minZ: bridge.start, maxZ: bridge.end };
}

/**
 * Attaches every island to one already placed by a straight bridge, so the archipelago is connected by construction.
 * The wharf comes first and the busiest districts settle closest to it.
 */
export function arrange(plans: readonly IslandPlan[], seed: number): { islands: PlacedIsland[]; bridges: PlacedBridge[] } {
  const order = [...plans].sort(
    (a, b) =>
      Number(b.district.label === '') - Number(a.district.label === '') ||
      b.district.unitCount - a.district.unitCount ||
      comparePaths(a.district.id, b.district.id),
  );
  const islands: PlacedIsland[] = [];
  const bridges: PlacedBridge[] = [];

  for (const plan of order) {
    if (islands.length === 0) {
      islands.push({ plan, rect: rectAt(-plan.width / 2, -plan.depth / 2, plan) });
      continue;
    }
    const spot = bestSpot(plan, islands, bridges, seed);
    bridges.push({ ...spot.bridge, from: spot.host, to: islands.length });
    islands.push({ plan, rect: spot.rect });
  }
  addShortcuts(islands, bridges);
  return { islands, bridges };
}

const rectAt = (x: number, z: number, plan: IslandPlan): Rect => ({
  minX: x,
  minZ: z,
  maxX: x + plan.width,
  maxZ: z + plan.depth,
});

interface Spot {
  readonly score: number;
  readonly host: number;
  readonly rect: Rect;
  readonly bridge: Omit<PlacedBridge, 'from' | 'to'>;
}

function bestSpot(
  plan: IslandPlan,
  islands: readonly PlacedIsland[],
  bridges: readonly PlacedBridge[],
  seed: number,
): Spot {
  let best: Spot | null = null;
  // The channel widens only if the archipelago is too crowded for the usual one.
  for (let gap = CHANNEL; best === null; gap += 9) {
    for (const [hostIndex, host] of islands.entries()) {
      for (const rect of candidates(host.rect, plan, gap)) {
        const bridge = span(host.rect, rect);
        if (!bridge) continue;
        const crossing = bridgeRect(bridge);
        const blocked =
          islands.some((other, i) => overlaps(rect, other.rect, i === hostIndex ? 1 : ISLAND_MARGIN)) ||
          islands.some((other, i) => i !== hostIndex && overlaps(crossing, other.rect, 4)) ||
          bridges.some((other) => overlaps(bridgeRect(other), rect, 5) || overlaps(bridgeRect(other), crossing, 5));
        if (blocked) continue;
        const cx = (rect.minX + rect.maxX) / 2;
        const cz = (rect.minZ + rect.maxZ) / 2;
        const jitter = unit(`${plan.district.id}|${Math.round(cx)}|${Math.round(cz)}`, seed);
        const score = Math.hypot(cx, cz * 1.2) * (0.94 + 0.12 * jitter);
        if (!best || score < best.score) best = { score, host: hostIndex, rect, bridge };
      }
    }
  }
  return best;
}

/** Positions on the four sides of a host, slid along each side. */
function* candidates(host: Rect, plan: IslandPlan, gap: number): Generator<Rect> {
  const slides = [0.5, 0.2, 0.8, 0, 1];
  const hostWidth = host.maxX - host.minX;
  const hostDepth = host.maxZ - host.minZ;
  for (const slide of slides) {
    const x = host.minX - plan.width + MIN_OVERLAP + slide * (hostWidth + plan.width - 2 * MIN_OVERLAP);
    const z = host.minZ - plan.depth + MIN_OVERLAP + slide * (hostDepth + plan.depth - 2 * MIN_OVERLAP);
    yield rectAt(x, host.minZ - gap - plan.depth, plan);
    yield rectAt(x, host.maxZ + gap, plan);
    yield rectAt(host.minX - gap - plan.width, z, plan);
    yield rectAt(host.maxX + gap, z, plan);
  }
}

/** A straight crossing between two quays, away from their corners. */
function span(a: Rect, b: Rect): Omit<PlacedBridge, 'from' | 'to'> | null {
  const lowX = Math.max(a.minX, b.minX) + CORNER;
  const highX = Math.min(a.maxX, b.maxX) - CORNER;
  const lowZ = Math.max(a.minZ, b.minZ) + CORNER;
  const highZ = Math.min(a.maxZ, b.maxZ) - CORNER;
  if (highX >= lowX - 1e-6) {
    const at = (lowX + highX) / 2;
    if (a.maxZ <= b.minZ) return { axis: 'z', at, start: a.maxZ, end: b.minZ };
    if (b.maxZ <= a.minZ) return { axis: 'z', at, start: b.maxZ, end: a.minZ };
  }
  if (highZ >= lowZ - 1e-6) {
    const at = (lowZ + highZ) / 2;
    if (a.maxX <= b.minX) return { axis: 'x', at, start: a.maxX, end: b.minX };
    if (b.maxX <= a.minX) return { axis: 'x', at, start: b.maxX, end: a.minX };
  }
  return null;
}

/** A few extra crossings make loops, so that walks do not always lead through the wharf. */
function addShortcuts(islands: readonly PlacedIsland[], bridges: PlacedBridge[]): void {
  let allowance = Math.ceil(islands.length / 3);
  for (let i = 0; i < islands.length && allowance > 0; i++) {
    for (let j = i + 1; j < islands.length && allowance > 0; j++) {
      const a = islands[i];
      const b = islands[j];
      if (!a || !b || bridges.some((x) => (x.from === i && x.to === j) || (x.from === j && x.to === i))) continue;
      const bridge = span(a.rect, b.rect);
      if (!bridge || bridge.end - bridge.start > MAX_SPAN) continue;
      const rect = bridgeRect(bridge);
      if (islands.some((other, k) => k !== i && k !== j && overlaps(rect, other.rect, 4))) continue;
      if (bridges.some((other) => overlaps(bridgeRect(other), rect, 5))) continue;
      bridges.push({ ...bridge, from: i, to: j });
      allowance--;
    }
  }
}
