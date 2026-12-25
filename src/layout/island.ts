import { unit } from '../domain/random.ts';
import type { Block, BuildingKind, Character, Rect } from '../domain/types.ts';
import type { BlockPlan, Unit } from './districts.ts';
import { BACK_YARD, PLOT_DEPTH, QUAY_EDGE, SETBACK, STREET } from './metrics.ts';
import type { Quarter } from './quarters.ts';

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

/** Metres of beach on each side, zero where there is a quay. */
export interface Shore {
  readonly north: number;
  readonly east: number;
  readonly south: number;
  readonly west: number;
}

/** All coordinates count from the corner of the level ground, without beaches. */
export interface IslandPlan {
  readonly quarter: Quarter;
  readonly width: number;
  readonly depth: number;
  readonly shore: Shore;
  readonly blocks: readonly Block[];
  readonly squares: readonly Rect[];
  readonly plots: readonly LocalPlot[];
  /** z of every street running along x, from north (small z) to south. */
  readonly streets: readonly number[];
  /** x of the two avenues that close the ring. */
  readonly avenues: readonly [number, number];
  /** Passages between blocks; each joins street `row` and `row + 1`. */
  readonly alleys: readonly { readonly x: number; readonly row: number }[];
}

/** How closely a quarter is built. Metres. */
interface Form {
  /** Air between two houses. */
  readonly gap: number;
  readonly street: number;
  readonly alley: number;
  /** Ground between two rows of houses that turn their backs to each other. */
  readonly court: number;
  /** Width of the square, and the least number of buildings for which there is one. */
  readonly square: number;
  readonly from: number;
  /** Width of a quarter as a share of its depth, from and to. */
  readonly shape: readonly [number, number];
}

/** Old towns are narrow, gardens have room, docks need place for what is unloaded. */
const FORMS: Readonly<Record<Exclude<Character, 'town'>, Form>> = {
  gardens: { gap: 5.6, street: 9, alley: 9, court: 15, square: 38, from: 5, shape: [0.9, 1.8] },
  shipyard: { gap: 2.6, street: 10, alley: 8, court: 7, square: 33, from: 5, shape: [1.2, 2.4] },
  docks: { gap: 2, street: 11, alley: 8, court: 6, square: 34, from: 5, shape: [1.3, 2.6] },
  village: { gap: 3.6, street: 8, alley: 7, court: 10, square: 24, from: 6, shape: [1.1, 2.4] },
  market: { gap: 1.6, street: 9, alley: 7, court: 7, square: 32, from: 4, shape: [0.9, 1.5] },
};
/** Most quarters of a project are plain towns, and no two towns of the south are laid out alike. One for each colour family. */
const TOWNS: readonly Form[] = [
  // Avenues with palms and courtyards full of lemon trees.
  { gap: 1.2, street: 10, alley: 6, court: 9, square: 27, from: 12, shape: [0.8, 1.5] },
  // Houses of an island, each on its own, down to the beach.
  { gap: 4.4, street: 7, alley: 8, court: 10, square: 22, from: 14, shape: [1.1, 2.2] },
  // Drawn with a ruler after an earthquake.
  { gap: 2, street: 12, alley: 9, court: 8, square: 34, from: 10, shape: [0.9, 1.3] },
  // Narrow lanes under a volcano.
  { gap: 0.6, street: 7, alley: 4.6, court: 4.6, square: 21, from: 14, shape: [0.7, 1.4] },
  // One long front of fishermen's houses along the water.
  { gap: 0.3, street: 9, alley: 5, court: 7, square: 22, from: 16, shape: [1.8, 3.4] },
];
const formOf = ({ character, tone }: Quarter): Form => (character === 'town' ? (TOWNS[tone % TOWNS.length] ?? FORMS.market) : FORMS[character]);

const MIN_INNER_WIDTH = 24;
/** Beaches are as wide as this. */
const BEACH = 9;

type Item = { readonly block: BlockPlan; readonly front: readonly Unit[]; readonly back: readonly Unit[]; readonly width: number } | { readonly block: null; readonly width: number };

const slot = (item: Unit, { gap }: Form): number => FOOTPRINT[item.kind][0] + FOOTPRINT[item.kind][1] + gap;
const rowWidth = (units: readonly Unit[], form: Form): number => units.reduce((sum, item) => sum + slot(item, form), 0);

/** A block of more than three buildings has two rows of them. */
function toItem(block: BlockPlan, form: Form): Item {
  const columns = block.units.length > 3 ? Math.ceil(block.units.length / 2) : block.units.length;
  const [front, back] = [block.units.slice(0, columns), block.units.slice(columns)];
  return { block, front, back, width: Math.max(rowWidth(front, form), rowWidth(back, form)) };
}

const doubled = (item: Item): boolean => item.block === null || item.back.length > 0;

export function planIsland(quarter: Quarter): IslandPlan {
  const { seed } = quarter;
  const form = formOf(quarter);
  const taste = (salt: number) => unit(quarter.id, seed + salt);
  const items = quarter.blocks.map((block) => toItem(block, form));
  if (quarter.unitCount >= form.from) items.splice(Math.floor(items.length * (0.35 + 0.4 * taste(1))), 0, { block: null, width: form.square });
  const [narrow, wide] = form.shape;
  const rows = arrangeRows(items, form, narrow + (wide - narrow) * taste(2));
  const inner = Math.max(MIN_INNER_WIDTH, ...rows.map((row) => row.reduce((sum, item) => sum + item.width, 0) + form.alley * (row.length - 1)));
  const left = QUAY_EDGE + STREET;
  const width = inner + 2 * left;

  const blocks: Block[] = [];
  const squares: Rect[] = [];
  const plots: LocalPlot[] = [];
  const alleys: { x: number; row: number }[] = [];
  const streets = [QUAY_EDGE + STREET / 2];
  let z = QUAY_EDGE + STREET;

  rows.forEach((row, rowIndex) => {
    const depth = row.some(doubled) ? 2 * PLOT_DEPTH + form.court : PLOT_DEPTH + BACK_YARD;
    const used = row.reduce((sum, item) => sum + item.width, 0);
    // Spare width becomes a square at both ends of the row rather than a gap in its middle.
    const gap = row.length > 1 ? Math.min(form.alley * 1.6, (inner - used) / (row.length - 1)) : 0;
    let x = left + (inner - used - gap * (row.length - 1)) / 2;

    row.forEach((item, itemIndex) => {
      const rect = { minX: x, minZ: z, maxX: x + item.width, maxZ: z + depth };
      if (item.block === null) squares.push(rect);
      else {
        const garden = item.back.length > 0 ? { minX: x + 1.4, maxX: x + item.width - 1.4, minZ: z + PLOT_DEPTH + 1, maxZ: z + depth - PLOT_DEPTH - 1 } : null;
        blocks.push({ folder: item.block.folder, rect, garden });
        for (const [units, facing] of [[item.front, 1], [item.back, -1]] as const) {
          let at = x + (item.width - rowWidth(units, form)) / 2;
          for (const one of units) {
            const wide1 = slot(one, form);
            plots.push(placeUnit(one, { centreX: at + wide1 / 2, front: facing > 0 ? z + depth : z, facing, street: facing > 0 ? rowIndex + 1 : rowIndex }));
            at += wide1;
          }
        }
      }
      x += item.width;
      if (itemIndex < row.length - 1) alleys.push({ x: x + gap / 2, row: rowIndex });
      x += gap;
    });

    const street = rowIndex === rows.length - 1 ? STREET : form.street;
    z += depth + street;
    streets.push(z - street / 2);
  });

  return {
    quarter, width, depth: z + QUAY_EDGE, shore: shoreOf(quarter, taste), blocks, squares, plots, streets,
    avenues: [QUAY_EDGE + STREET / 2, width - QUAY_EDGE - STREET / 2],
    alleys,
  };
}

/** Villages lie on beaches, gardens have one. The south is where the piers are. */
function shoreOf({ character, tone }: Quarter, taste: (salt: number) => number): Shore {
  const some = (chance: number, salt: number) => (taste(salt) < chance ? BEACH : 0);
  if (character === 'village') return { north: some(0.7, 3), east: BEACH, south: 0, west: some(0.7, 4) };
  if (character === 'gardens') return taste(3) < 0.5 ? { north: 0, east: BEACH, south: 0, west: 0 } : { north: BEACH, east: 0, south: 0, west: some(0.5, 4) };
  if (character !== 'town') return { north: 0, east: 0, south: 0, west: 0 };
  switch (tone) {
    case 0: return { north: 0, east: some(0.3, 3), south: 0, west: some(0.45, 4) };
    case 1: return { north: some(0.6, 3), east: some(0.8, 4), south: 0, west: BEACH };
    case 3: return { north: some(0.55, 3), east: some(0.35, 4), south: 0, west: 0 };
    case 4: return { north: 0, east: some(0.5, 3), south: 0, west: some(0.4, 4) };
    default: return { north: 0, east: 0, south: 0, west: 0 };
  }
}

/** Rows of similar width. `shape` is the width of the whole as a share of its depth. */
function arrangeRows(items: readonly Item[], form: Form, shape: number): Item[][] {
  const widths = items.map((item) => item.width + form.alley);
  let remaining = widths.reduce((sum, width) => sum + width, 0);
  const rowDepth = 2 * PLOT_DEPTH + form.court + form.street;
  const count = Math.max(1, Math.min(items.length, Math.round(Math.sqrt(remaining / (rowDepth * shape)))));
  const rows: Item[][] = [[]];
  let width = 0;
  items.forEach((item, i) => {
    const next = widths[i] ?? 0;
    const target = (remaining + width) / (count - rows.length + 1);
    if (width > 0 && width + next / 2 > target && rows.length < count) {
      rows.push([]);
      width = 0;
    }
    rows.at(-1)?.push(item);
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
