import { unit } from '../domain/random.ts';
import type { BuildingKind, Rect } from '../domain/types.ts';
import type { BlockPlan, District, Unit } from './districts.ts';
import {
  ALLEY,
  BACK_YARD,
  COURTYARD,
  PITCH,
  PLOT_DEPTH,
  QUAY_EDGE,
  SETBACK,
  STREET,
} from './metrics.ts';

/** A building in the island's own coordinates, before the archipelago is arranged. */
export interface LocalPlot {
  readonly unit: Unit;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly facing: 1 | -1;
  readonly doorZ: number;
  readonly street: number;
  readonly seed: number;
  readonly rhythm: number;
}

export interface IslandPlan {
  readonly district: District;
  readonly width: number;
  readonly depth: number;
  readonly blocks: readonly { readonly folder: string; readonly rect: Rect }[];
  readonly plots: readonly LocalPlot[];
  /** z of every street running along x, from north (small z) to south. */
  readonly streets: readonly number[];
  /** x of the two avenues that close the ring. */
  readonly avenues: readonly [number, number];
  /** Passages between blocks; each joins street `row` and `row + 1`. */
  readonly alleys: readonly { readonly x: number; readonly row: number }[];
}

const MIN_INNER_WIDTH = 24;
const doubled = (block: BlockPlan): boolean => block.units.length > 3;
const columns = (block: BlockPlan): number => (doubled(block) ? Math.ceil(block.units.length / 2) : block.units.length);
const blockWidth = (block: BlockPlan): number => columns(block) * PITCH;

export function planIsland(district: District): IslandPlan {
  const rows = arrangeRows(district.blocks);
  const inner = Math.max(
    MIN_INNER_WIDTH,
    ...rows.map((row) => row.reduce((sum, block) => sum + blockWidth(block), 0) + ALLEY * (row.length - 1)),
  );
  const left = QUAY_EDGE + STREET;
  const width = inner + 2 * left;

  const blocks: { folder: string; rect: Rect }[] = [];
  const plots: LocalPlot[] = [];
  const alleys: { x: number; row: number }[] = [];
  const streets = [QUAY_EDGE + STREET / 2];
  let z = QUAY_EDGE + STREET;

  rows.forEach((row, rowIndex) => {
    const isDouble = row.some(doubled);
    const depth = isDouble ? 2 * PLOT_DEPTH + COURTYARD : PLOT_DEPTH + BACK_YARD;
    const used = row.reduce((sum, block) => sum + blockWidth(block), 0);
    // Spare width becomes a square at both ends of the row rather than a gap in its middle.
    const gap = row.length > 1 ? Math.min(ALLEY * 1.6, (inner - used) / (row.length - 1)) : 0;
    let x = left + (inner - used - gap * (row.length - 1)) / 2;

    row.forEach((block, blockIndex) => {
      const cols = columns(block);
      blocks.push({ folder: block.folder, rect: { minX: x, minZ: z, maxX: x + cols * PITCH, maxZ: z + depth } });
      block.units.forEach((item, index) => {
        const back = index >= cols;
        plots.push(placeUnit(item, {
          centreX: x + (index % cols + 0.5) * PITCH,
          front: back ? z : z + depth,
          facing: back ? -1 : 1,
          street: back ? rowIndex : rowIndex + 1,
        }));
      });
      x += cols * PITCH;
      if (blockIndex < row.length - 1) alleys.push({ x: x + gap / 2, row: rowIndex });
      x += gap;
    });

    z += depth + STREET;
    streets.push(z - STREET / 2);
  });

  return {
    district,
    width,
    depth: z + QUAY_EDGE,
    blocks,
    plots,
    streets,
    avenues: [QUAY_EDGE + STREET / 2, width - QUAY_EDGE - STREET / 2],
    alleys,
  };
}

/** Rows of similar width, so that an island stays a compact quay and not a strip. */
function arrangeRows(blocks: readonly BlockPlan[]): BlockPlan[][] {
  const widths = blocks.map((block) => blockWidth(block) + ALLEY);
  let remaining = widths.reduce((sum, width) => sum + width, 0);
  const rowDepth = 2 * PLOT_DEPTH + COURTYARD + STREET;
  const count = Math.max(1, Math.round(Math.sqrt(remaining / (rowDepth * 1.35))));
  const rows: BlockPlan[][] = [[]];
  let width = 0;
  blocks.forEach((block, i) => {
    const next = widths[i] ?? 0;
    const target = (remaining + width) / (count - rows.length + 1);
    if (width > 0 && width + next / 2 > target && rows.length < count) {
      rows.push([]);
      width = 0;
    }
    rows.at(-1)?.push(block);
    width += next;
    remaining -= next;
  });
  return rows;
}

/** Height is a bounded logarithm of size: 1 kB ≈ 15 m, 32 kB ≈ 34 m, never above 46 m. */
export function heightFor(sizeBytes: number, kind: BuildingKind): number {
  const full = Math.min(46, 5 + 4 * Math.log2(1 + Math.max(0, sizeBytes) / 220));
  const share = { tower: 1, library: 0.6, workshop: 0.5, warehouse: 0.42, group: 0.7 }[kind];
  return Math.max(kind === 'tower' ? 6 : 4.4, full * share);
}

const FOOTPRINT: Readonly<Record<BuildingKind, readonly [number, number, number]>> = {
  tower: [6.2, 1.4, 6.8],
  library: [8.6, 1, 8.6],
  workshop: [9, 0.8, 8.2],
  warehouse: [9.2, 0.7, 8.8],
  group: [9.8, 0, 9.2],
};

function placeUnit(
  item: Unit,
  site: { centreX: number; front: number; facing: 1 | -1; street: number },
): LocalPlot {
  const seed = unit(item.id);
  const [base, spread, depth] = FOOTPRINT[item.kind];
  const doorZ = site.front - site.facing * SETBACK;
  return {
    unit: item,
    x: site.centreX,
    z: doorZ - (site.facing * depth) / 2,
    width: base + spread * seed,
    depth,
    height: heightFor(item.sizeBytes, item.kind),
    facing: site.facing,
    doorZ,
    street: site.street,
    seed,
    rhythm: unit(item.language, 7),
  };
}
