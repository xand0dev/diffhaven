import { unit } from '../domain/random.ts';
import type { Rect } from '../domain/types.ts';
import type { IslandPlan } from './island.ts';
import { BRIDGE_WIDTH, CANAL, CHANNEL, ISLAND_MARGIN } from './metrics.ts';

export interface PlacedIsland {
  readonly plan: IslandPlan;
  readonly rect: Rect;
  /** Without the beaches. */
  readonly land: Rect;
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
const MAX_SPAN = 58;

export const overlaps = (a: Rect, b: Rect, margin = 0): boolean =>
  a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;

export function bridgeRect(bridge: Omit<PlacedBridge, 'from' | 'to'>): Rect {
  const half = BRIDGE_WIDTH / 2;
  return bridge.axis === 'x'
    ? { minX: bridge.start, maxX: bridge.end, minZ: bridge.at - half, maxZ: bridge.at + half }
    : { minX: bridge.at - half, maxX: bridge.at + half, minZ: bridge.start, maxZ: bridge.end };
}

/**
 * Attaches every island to one already placed by a straight bridge, so the archipelago is connected by construction. The wharf comes
 * first and the busiest districts settle closest to it. The quarters of one district stay together with narrow canals between them.
 */
export function arrange(plans: readonly IslandPlan[], seed: number): { islands: PlacedIsland[]; bridges: PlacedBridge[] } {
  const size = new Map<number, number>();
  for (const { quarter } of plans) size.set(quarter.district, (size.get(quarter.district) ?? 0) + quarter.unitCount);
  const first = (plan: IslandPlan) => Number(plan.quarter.character === 'market');
  const order = plans.map((plan, i) => ({ plan, i })).sort(
    (a, b) =>
      first(b.plan) - first(a.plan) ||
      (size.get(b.plan.quarter.district) ?? 0) - (size.get(a.plan.quarter.district) ?? 0) ||
      a.plan.quarter.district - b.plan.quarter.district ||
      a.i - b.i,
  );
  const islands: PlacedIsland[] = [];
  const bridges: PlacedBridge[] = [];

  for (const { plan } of order) {
    if (islands.length === 0) {
      islands.push(placedAt(-plan.width / 2, -plan.depth / 2, plan));
      continue;
    }
    const spot = bestSpot(plan, islands, bridges, seed);
    bridges.push({ ...spot.bridge, from: spot.host, to: islands.length });
    islands.push(spot.island);
  }
  addShortcuts(islands, bridges);
  return { islands, bridges };
}

const outerWidth = ({ width, shore }: IslandPlan): number => width + shore.west + shore.east;
const outerDepth = ({ depth, shore }: IslandPlan): number => depth + shore.north + shore.south;

/** `x` and `z` are the corner of the whole island with its beaches. */
const placedAt = (x: number, z: number, plan: IslandPlan): PlacedIsland => {
  const [minX, minZ] = [x + plan.shore.west, z + plan.shore.north];
  return {
    plan,
    rect: { minX: x, minZ: z, maxX: x + outerWidth(plan), maxZ: z + outerDepth(plan) },
    land: { minX, minZ, maxX: minX + plan.width, maxZ: minZ + plan.depth },
  };
};

interface Spot {
  readonly score: number;
  readonly host: number;
  readonly island: PlacedIsland;
  readonly bridge: Omit<PlacedBridge, 'from' | 'to'>;
}

/** Water before the first quay that stays open, so that whoever sets off there has the harbour before the bow. */
const basinOf = ({ land }: PlacedIsland): Rect => {
  const x = (land.minX + land.maxX) / 2;
  return { minX: x - 17, maxX: x + 17, minZ: land.maxZ + 1, maxZ: land.maxZ + 78 };
};

const middleOf = ({ minX, maxX, minZ, maxZ }: Rect): readonly [number, number] => [(minX + maxX) / 2, (minZ + maxZ) / 2];

function bestSpot(plan: IslandPlan, islands: readonly PlacedIsland[], bridges: readonly PlacedBridge[], seed: number): Spot {
  const { district } = plan.quarter;
  const own = islands.filter((island) => island.plan.quarter.district === district);
  const home = own.map(({ rect }) => middleOf(rect)).reduce(([ax, az], [x, z]) => [ax + x / own.length, az + z / own.length], [0, 0]);
  const basin = islands[0] && basinOf(islands[0]);
  let best: Spot | null = null;
  // The water widens only if the archipelago is too crowded for the usual way.
  for (let wider = 0; best === null; wider += 9) {
    for (const [hostIndex, host] of islands.entries()) {
      const near = host.plan.quarter.district === district;
      if (own.length > 0 && !near) continue;
      for (const island of candidates(host.rect, plan, (near ? CANAL : CHANNEL) + wider)) {
        const { rect } = island;
        const bridge = span(host.land, island.land);
        if (!bridge) continue;
        const crossing = bridgeRect(bridge);
        const blocked =
          (basin && (overlaps(rect, basin) || overlaps(crossing, basin))) ||
          islands.some((other, i) => overlaps(rect, other.rect, i === hostIndex ? 1 : other.plan.quarter.district === district ? CANAL - 0.5 : ISLAND_MARGIN)) ||
          islands.some((other, i) => i !== hostIndex && overlaps(crossing, other.rect, 4)) ||
          bridges.some((other) => overlaps(bridgeRect(other), rect, 5) || overlaps(bridgeRect(other), crossing, 5));
        if (blocked) continue;
        const [cx, cz] = middleOf(rect);
        const jitter = unit(`${plan.quarter.id}|${Math.round(cx)}|${Math.round(cz)}`, seed);
        // The first quarter of a district looks for a place near the wharf, the others gather around it.
        const away = Math.hypot(cx, cz * 1.2) * (own.length > 0 ? 0.3 : 1) + (own.length > 0 ? Math.hypot(cx - home[0], (cz - home[1]) * 1.1) : 0);
        // Two parts of the city in the same colours should not lie side by side, unless they belong together.
        const alike = islands.some((other) => other.plan.quarter.tone === plan.quarter.tone && other.plan.quarter.paint !== plan.quarter.paint && overlaps(rect, other.rect, 34));
        const score = away * (0.94 + 0.12 * jitter) + (alike ? 70 : 0);
        if (!best || score < best.score) best = { score, host: hostIndex, island, bridge };
      }
    }
  }
  return best;
}

/** Positions on the four sides of a host, slid along each side. Some of them continue one of its edges, so that canals run on. */
function* candidates(host: Rect, plan: IslandPlan, gap: number): Generator<PlacedIsland> {
  const [width, depth] = [outerWidth(plan), outerDepth(plan)];
  const slides = [0.5, 0.2, 0.8, 0, 1];
  const xs = slides.map((slide) => host.minX - width + MIN_OVERLAP + slide * (host.maxX - host.minX + width - 2 * MIN_OVERLAP));
  const zs = slides.map((slide) => host.minZ - depth + MIN_OVERLAP + slide * (host.maxZ - host.minZ + depth - 2 * MIN_OVERLAP));
  for (const x of [...xs, host.minX, host.maxX - width]) {
    yield placedAt(x, host.minZ - gap - depth, plan);
    yield placedAt(x, host.maxZ + gap, plan);
  }
  for (const z of [...zs, host.minZ, host.maxZ - depth]) {
    yield placedAt(host.minX - gap - width, z, plan);
    yield placedAt(host.maxX + gap, z, plan);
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

/** Every canal within a district gets its bridge, and a few wide channels do, so that walks do not always lead through the wharf. */
function addShortcuts(islands: readonly PlacedIsland[], bridges: PlacedBridge[]): void {
  const districtOf = (i: number) => islands[i]?.plan.quarter.district;
  const districts = new Set(islands.map(({ plan }) => plan.quarter.district)).size;
  for (const within of [true, false]) {
    let allowance = within ? Infinity : Math.ceil(districts * 0.6);
    for (let i = 0; i < islands.length && allowance > 0; i++) {
      for (let j = i + 1; j < islands.length && allowance > 0; j++) {
        const a = islands[i];
        const b = islands[j];
        if (!a || !b || (districtOf(i) === districtOf(j)) !== within || bridges.some((x) => (x.from === i && x.to === j) || (x.from === j && x.to === i))) continue;
        // Two districts need no second bridge between them.
        if (!within && bridges.some(({ from, to }) => [districtOf(from), districtOf(to)].every((d) => d === districtOf(i) || d === districtOf(j)) && districtOf(from) !== districtOf(to))) continue;
        const bridge = span(a.land, b.land);
        if (!bridge || bridge.end - bridge.start > MAX_SPAN) continue;
        const rect = bridgeRect(bridge);
        if (islands[0] && overlaps(rect, basinOf(islands[0]))) continue;
        if (islands.some((other, k) => k !== i && k !== j && overlaps(rect, other.rect, 4))) continue;
        if (bridges.some((other) => overlaps(bridgeRect(other), rect, 5))) continue;
        bridges.push({ ...bridge, from: i, to: j });
        allowance--;
      }
    }
  }
}
