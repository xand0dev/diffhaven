import { comparePaths } from '../domain/paths.ts';
import { hash32 } from '../domain/random.ts';
import { refKey } from '../domain/repo-ref.ts';
import type { Bridge, CityLayout, Island, Parcel, Pier, Rect, Snapshot } from '../domain/types.ts';
import { arrange, type PlacedBridge, type PlacedIsland } from './archipelago.ts';
import { planDistricts } from './districts.ts';
import { GraphBuilder, StreetLine } from './graph.ts';
import { planIsland } from './island.ts';
import { BRIDGE_WIDTH, PIER_LENGTH, QUAY_EDGE, QUAY_Y, STREET } from './metrics.ts';

export const BUDGET = { desktop: 1200, compact: 350 } as const;

/** More files than this in one pull request share buildings like all others. */
const MOST_ALONE = 150;

/**
 * Turns a snapshot into a city. Pure: no clock, no locale, no input order, no commit in the seed. The files of a pull
 * request are what the visitor came for, so they do not disappear in the shared building of their folder.
 */
export function planCity(snapshot: Pick<Snapshot, 'ref' | 'files'> & Partial<Pick<Snapshot, 'change'>>, budget: number = BUDGET.desktop): CityLayout {
  const files = [...snapshot.files].sort((a, b) => comparePaths(a.path, b.path));
  const seed = hash32(refKey(snapshot.ref));
  const alone = new Set((snapshot.change?.files ?? []).slice(0, Math.min(MOST_ALONE, budget / 3)).map(({ path }) => path));
  const { islands: placed, bridges: crossings } = arrange(planDistricts(files, budget, alone).map(planIsland), seed);

  const graph = new GraphBuilder();
  const rings = placed.map((island) => streetsOf(island));
  const bridges = crossings.map((crossing) => joinBridge(crossing, rings));
  const pierSpots = placed.map((island, index) => pierSpot(island, index, crossings));
  placed.forEach((island, index) => {
    const spot = pierSpots[index];
    if (spot) rings[index]?.streets.at(-1)?.stop(spot.x);
    for (const plot of island.plan.plots) {
      rings[index]?.streets[plot.street]?.stop(island.rect.minX + plot.x);
    }
  });
  for (const ring of rings) for (const line of ring.all) graph.addLine(line);
  for (const bridge of bridges) graph.connect(graph.node(bridge.headA), graph.node(bridge.headB), 'bridge');

  const parcels: Parcel[] = [];
  const parcelByPath = new Map<string, number>();
  const islands = placed.map((island, islandIndex): Island => {
    const { minX, minZ } = island.rect;
    const own: number[] = [];
    for (const plot of island.plan.plots) {
      const index = parcels.length;
      const door = { x: minX + plot.x, y: QUAY_Y, z: minZ + plot.doorZ };
      const doorNode = graph.node(door);
      const street = rings[islandIndex]?.streets[plot.street];
      if (street) graph.connect(doorNode, graph.node(street.point(door.x)), 'door');
      own.push(index);
      for (const path of plot.unit.paths) parcelByPath.set(path, index);
      parcels.push({
        id: plot.unit.id,
        index,
        island: islandIndex,
        kind: plot.unit.kind,
        label: plot.unit.label,
        paths: plot.unit.paths,
        x: minX + plot.x,
        z: minZ + plot.z,
        width: plot.width,
        depth: plot.depth,
        height: plot.height,
        facing: plot.facing,
        door,
        doorNode,
        seed: plot.seed,
        rhythm: plot.rhythm,
      });
    }
    return {
      index: islandIndex,
      id: island.plan.district.id,
      label: island.plan.district.label,
      rect: island.rect,
      blocks: island.plan.blocks.map((block) => ({ folder: block.folder, rect: shift(block.rect, minX, minZ) })),
      parcels: own,
    };
  });

  const piers = pierSpots.map((spot, island): Pier => {
    const street = rings[island]?.streets.at(-1);
    const node = graph.node(street ? street.point(spot.x) : { x: spot.x, y: QUAY_Y, z: spot.z });
    return { island, node, position: { x: spot.x, y: QUAY_Y, z: spot.z + PIER_LENGTH / 2 }, facing: { x: 0, z: 1 } };
  });

  const layout = {
    seed,
    islands,
    parcels,
    parcelByPath,
    graph: graph.build(),
    bridges: bridges.map((joined) => joined.bridge),
    piers,
    bounds: boundsOf(placed),
  };
  return { ...layout, hash: digest(layout) };
}

interface Ring {
  readonly streets: readonly StreetLine[];
  readonly avenues: readonly [StreetLine, StreetLine];
  readonly all: readonly StreetLine[];
}

function streetsOf({ plan, rect }: PlacedIsland): Ring {
  const [west, east] = [rect.minX + plan.avenues[0], rect.minX + plan.avenues[1]];
  const zs = plan.streets.map((z) => rect.minZ + z);
  const streets = zs.map((z) => new StreetLine('x', z, west, east, 'street'));
  const north = zs[0] ?? rect.minZ;
  const south = zs.at(-1) ?? rect.maxZ;
  const avenues = [west, east].map((x) => new StreetLine('z', x, north, south, 'street')) as [StreetLine, StreetLine];
  for (const z of zs) for (const avenue of avenues) avenue.stop(z);
  const alleys = plan.alleys.map(({ x, row }) => {
    const at = rect.minX + x;
    streets[row]?.stop(at);
    streets[row + 1]?.stop(at);
    return new StreetLine('z', at, zs[row] ?? north, zs[row + 1] ?? south, 'alley');
  });
  return { streets, avenues, all: [...streets, ...avenues, ...alleys] };
}

/** Lets a bridge meet the ring streets of both quays. */
function joinBridge(crossing: PlacedBridge, rings: readonly Ring[]) {
  const { axis, at, start, end } = crossing;
  const inset = QUAY_EDGE + STREET / 2;
  const headFor = (island: number, edge: number, outward: 1 | -1) => {
    const ring = rings[island];
    const line = axis === 'z' ? (outward > 0 ? ring?.streets.at(-1) : ring?.streets[0]) : ring?.avenues[outward > 0 ? 1 : 0];
    return line ? line.stop(at) : axis === 'z' ? { x: at, y: QUAY_Y, z: edge - outward * inset } : { x: edge - outward * inset, y: QUAY_Y, z: at };
  };
  // `start` belongs to the island with the smaller coordinate, whichever side of the pair it is.
  const [low, high] = isBefore(crossing, rings) ? [crossing.from, crossing.to] : [crossing.to, crossing.from];
  const point = (value: number) => (axis === 'z' ? { x: at, y: QUAY_Y, z: value } : { x: value, y: QUAY_Y, z: at });
  const bridge: Bridge = { from: low, to: high, axis, a: point(start), b: point(end), width: BRIDGE_WIDTH };
  return {
    bridge,
    headA: headFor(low, start, 1),
    headB: headFor(high, end, -1),
  };
}

function isBefore({ from, to, axis }: PlacedBridge, rings: readonly Ring[]): boolean {
  const near = (index: number) =>
    axis === 'z' ? (rings[index]?.streets[0]?.fixed ?? 0) : (rings[index]?.avenues[0].fixed ?? 0);
  return near(from) < near(to);
}

/** The pier sits on the south quay, as far as possible from bridge heads. */
function pierSpot({ rect }: PlacedIsland, index: number, crossings: readonly PlacedBridge[]): { x: number; z: number } {
  const heads = crossings
    .filter((c) => c.axis === 'z' && (c.from === index || c.to === index) && Math.abs(c.start - rect.maxZ) < 1e-6)
    .map((c) => c.at);
  const width = rect.maxX - rect.minX;
  const spots = [0.5, 0.3, 0.7, 0.18, 0.82].map((share) => rect.minX + share * width);
  const clear = (x: number) => Math.min(12, ...heads.map((head) => Math.abs(head - x)));
  const best = spots.reduce((a, b) => (clear(b) > clear(a) + 1e-6 ? b : a));
  return { x: Math.round(best * 1000) / 1000, z: rect.maxZ };
}

const shift = (rect: Rect, x: number, z: number): Rect => ({
  minX: rect.minX + x,
  minZ: rect.minZ + z,
  maxX: rect.maxX + x,
  maxZ: rect.maxZ + z,
});

const boundsOf = (islands: readonly PlacedIsland[]): Rect =>
  islands.reduce<Rect>(
    (all, { rect }) => ({
      minX: Math.min(all.minX, rect.minX),
      minZ: Math.min(all.minZ, rect.minZ),
      maxX: Math.max(all.maxX, rect.maxX),
      maxZ: Math.max(all.maxZ, rect.maxZ),
    }),
    { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity },
  );

function digest(layout: Omit<CityLayout, 'hash'>): string {
  let a = 0;
  let b = 1;
  const add = (text: string) => {
    a = hash32(text, a);
    b = hash32(text, b);
  };
  const number = (value: number) => value.toFixed(3);
  for (const parcel of layout.parcels) {
    add(
      `${parcel.id}|${parcel.paths.length}|` +
        [parcel.x, parcel.z, parcel.width, parcel.depth, parcel.height, parcel.facing, parcel.doorNode].map(number).join('|'),
    );
  }
  layout.graph.nodes.forEach((node, i) =>
    add(`${number(node.x)}|${number(node.z)}|${layout.graph.edges[i]?.map((edge) => edge.to).join(',')}`),
  );
  for (const item of layout.bridges) add(`${item.from}>${item.to}|${number(item.a.x)}|${number(item.a.z)}`);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
