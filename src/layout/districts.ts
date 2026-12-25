import { comparePaths, extensionOf, folderOf } from '../domain/paths.ts';
import { roleOf } from '../domain/roles.ts';
import type { BuildingKind, FileRecord, FileRole } from '../domain/types.ts';
import { BLOCK_PLOTS, MAX_DISTRICTS } from './metrics.ts';

/** One future building: a file, or a group of files from one folder. */
export interface Unit {
  readonly id: string;
  readonly label: string;
  readonly kind: BuildingKind;
  readonly language: string;
  readonly paths: readonly string[];
  readonly sizeBytes: number;
}

export interface BlockPlan {
  readonly folder: string;
  readonly units: readonly Unit[];
}

export interface District {
  readonly id: string;
  readonly label: string;
  readonly blocks: readonly BlockPlan[];
  readonly unitCount: number;
}

interface Area {
  readonly id: string;
  readonly label: string;
  readonly files: readonly FileRecord[];
}

const DOMINANT_SHARE = 0.5;
const OUTER_ID = '~outer';

const KIND: Readonly<Record<FileRole, BuildingKind>> = {
  source: 'tower',
  document: 'library',
  test: 'workshop',
  resource: 'warehouse',
};

/** Splits a snapshot into islands of blocks, grouping files when the city would exceed its budget. Files in `alone` always get a building. */
export function planDistricts(files: readonly FileRecord[], budget: number, alone: ReadonlySet<string> = new Set()): readonly District[] {
  const areas = limitAreas(openDominant(splitByChild(files, ''), files.length));
  const folders = collapseFolders(areas, Math.max(areas.length, Math.floor(budget / 2)));
  const keep = keepPerFolder(folders, Math.max(1, budget - alone.size));
  return areas.map((area) => {
    const own = folders.filter((folder) => folder.area === area.id);
    const units = own.map((folder) => ({ folder: folder.path, units: toUnits(folder, keep, alone) }));
    const blocks = packBlocks(units);
    return {
      id: area.id,
      label: area.label,
      blocks,
      unitCount: blocks.reduce((sum, block) => sum + block.units.length, 0),
    };
  });
}

/** Files directly in `folder` form one area; every child folder forms another. */
function splitByChild(files: readonly FileRecord[], folder: string): Area[] {
  const prefix = folder === '' ? '' : `${folder}/`;
  const groups = new Map<string, FileRecord[]>();
  for (const file of files) {
    const rest = file.path.slice(prefix.length);
    const slash = rest.indexOf('/');
    const key = slash < 0 ? folder : prefix + rest.slice(0, slash);
    const group = groups.get(key);
    if (group) group.push(file);
    else groups.set(key, [file]);
  }
  return [...groups]
    .sort(([a], [b]) => comparePaths(a, b))
    .map(([path, members]) => ({ id: path === '' ? '~wharf' : path, label: path, files: members }));
}

/** When nearly everything lives in one folder, its children are the real districts. */
function openDominant(areas: Area[], total: number): Area[] {
  let current = areas;
  for (let round = 0; round < 2; round++) {
    const index = current.findIndex((area) => area.label !== '' && area.files.length > total * DOMINANT_SHARE);
    const dominant = current[index];
    if (!dominant) break;
    const children = splitByChild(dominant.files, dominant.label);
    if (children.filter((child) => child.label !== dominant.label).length < 2) break;
    current = [...current.slice(0, index), ...children, ...current.slice(index + 1)];
  }
  return current;
}

function limitAreas(areas: Area[]): Area[] {
  if (areas.length <= MAX_DISTRICTS) return areas;
  const ranked = [...areas].sort(
    (a, b) =>
      Number(b.label === '') - Number(a.label === '') ||
      b.files.length - a.files.length ||
      comparePaths(a.label, b.label),
  );
  const kept = ranked.slice(0, MAX_DISTRICTS - 1);
  const rest = ranked.slice(MAX_DISTRICTS - 1);
  const files = rest.flatMap((area) => area.files).sort((a, b) => comparePaths(a.path, b.path));
  return [...kept, { id: OUTER_ID, label: `${rest.length} smaller folders`, files }];
}

interface Folder {
  readonly area: string;
  readonly path: string;
  readonly files: readonly FileRecord[];
}

function groupBy<T>(things: readonly T[], keyOf: (thing: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const thing of things) {
    const key = keyOf(thing);
    const group = groups.get(key);
    if (group) group.push(thing);
    else groups.set(key, [thing]);
  }
  return groups;
}

/** Groups files by folder; when there are too many folders, deep ones are counted with their ancestors. */
function collapseFolders(areas: readonly Area[], limit: number): Folder[] {
  const deepest = areas.reduce(
    (max, area) => area.files.reduce((depth, file) => Math.max(depth, file.path.split('/').length - 1), max),
    0,
  );
  // Files of one folder always go the same way, so only folders are looked at again and again.
  const known = areas.map((area) => {
    const own = area.id === OUTER_ID ? 1 : area.label === '' ? 0 : area.label.split('/').length;
    const steps = groupBy(area.files, ({ path }) => folderOf(path));
    return { area: area.id, own, folders: [...steps].map(([path, files]) => ({ steps: path.split('/'), files })) };
  });
  for (let depth = deepest; ; depth--) {
    const groups = known.map(({ own, folders }) => groupBy(folders, ({ steps }) => steps.slice(0, Math.max(own, depth)).join('/')));
    if (groups.reduce((sum, { size }) => sum + size, 0) > limit && depth > 1) continue;
    return groups.flatMap((group, i) =>
      [...group].sort(([a], [b]) => comparePaths(a, b)).map(([path, parts]) => ({
        area: known[i]?.area ?? '', path, files: parts.length === 1 ? (parts[0]?.files ?? []) : parts.flatMap(({ files }) => files).sort((a, b) => comparePaths(a.path, b.path)),
      })),
    );
  }
}

/** The largest equal allowance per folder that keeps the city inside its budget. */
function keepPerFolder(folders: readonly Folder[], budget: number): number {
  const total = folders.reduce((sum, folder) => sum + folder.files.length, 0);
  if (total <= budget) return Number.POSITIVE_INFINITY;
  let low = 0;
  let high = budget;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const buildings = folders.reduce(
      (sum, folder) => sum + (folder.files.length <= middle + 1 ? folder.files.length : middle + 1),
      0,
    );
    if (buildings <= budget) low = middle;
    else high = middle - 1;
  }
  return low;
}

const RANK: Readonly<Record<FileRole, number>> = { source: 0, document: 1, test: 2, resource: 3 };

function toUnits(folder: Folder, keep: number, alone: ReadonlySet<string>): Unit[] {
  if (folder.files.length <= keep + 1) return folder.files.map(fileUnit);
  const ranked = folder.files.map((file) => ({ file, rank: alone.has(file.path) ? -1 : RANK[roleOf(file.path)] }))
    .sort(({ file: a, rank: ra }, { file: b, rank: rb }) => ra - rb || b.sizeBytes - a.sizeBytes || comparePaths(a.path, b.path))
    .map(({ file }) => file);
  const singles = keep + folder.files.filter(({ path }) => alone.has(path)).length;
  if (folder.files.length <= singles + 1) return folder.files.map(fileUnit);
  const single = ranked.slice(0, singles).sort((a, b) => comparePaths(a.path, b.path));
  const grouped = ranked.slice(singles).sort((a, b) => comparePaths(a.path, b.path));
  return [
    ...single.map(fileUnit),
    {
      id: `g:${folder.path}`,
      label: folder.path === '' ? 'Root files' : folder.path,
      kind: 'group',
      language: '',
      paths: grouped.map((file) => file.path),
      sizeBytes: grouped.reduce((sum, file) => sum + file.sizeBytes, 0),
    },
  ];
}

const fileUnit = (file: FileRecord): Unit => ({
  id: `f:${file.path}`,
  label: file.path,
  kind: KIND[roleOf(file.path)],
  language: extensionOf(file.path),
  paths: [file.path],
  sizeBytes: file.sizeBytes,
});

/** Neighbouring small folders share a block; a large folder takes several. */
function packBlocks(folders: readonly { folder: string; units: readonly Unit[] }[]): BlockPlan[] {
  const blocks: { folder: string; units: Unit[] }[] = [];
  for (const { folder, units } of folders) {
    let block = blocks.at(-1);
    const fits = block && block.units.length + units.length <= BLOCK_PLOTS && block.units.length < 6;
    if (!block || !fits) blocks.push((block = { folder, units: [] }));
    for (const unit of units) {
      if (block.units.length === BLOCK_PLOTS) blocks.push((block = { folder, units: [] }));
      block.units.push(unit);
    }
  }
  return blocks;
}
