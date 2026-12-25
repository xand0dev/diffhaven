import type { Emphasis, Signal } from '../scene/port.ts';
import type { AppState, City } from './state.ts';
import { directUsers } from '../code/graph.ts';
import { baseName } from '../domain/paths.ts';
import { signposts } from '../layout/signposts.ts';

const MOST_LINKS = 160;
const PINS = 9;
const RANK: Readonly<Record<Signal, number>> = { added: 0, steady: 1, alarm: 2 };

/** What the city shows as the answer to a question: a change with its surroundings, the users of a file, a first walk. */
export function emphasisOf({ city, review, atlas, guide, lens }: Pick<AppState, 'city' | 'review' | 'atlas' | 'guide' | 'lens'>): Emphasis | null {
  if (!city) return null;
  if (lens?.kind === 'users') {
    const users = atlas ? directUsers(atlas.graph, lens.path) : [];
    return draw(city, [[lens.path, 'steady']], users, users.map((user) => [lens.path, user, false]), [[lens.path, baseName(lens.path)]]);
  }
  if (lens?.kind === 'start') {
    const stops = (guide ?? []).map(({ path }) => path);
    return draw(city, stops.map((path) => [path, 'steady']), [], [], number(stops));
  }
  const { change } = city.snapshot;
  if (!change) return null;
  const present = change.files.filter(({ status }) => status !== 'removed');
  const signals = present.map(({ path, status }): [string, Signal] => [path, status === 'added' ? 'added' : 'steady']);
  const findings = review?.findings ?? [];
  for (const { path, level } of findings) if (level === 'broken') signals.push([path, 'alarm']);
  const links: [string, string, boolean][] = findings.map(({ target, path, level }) => [target, path, level === 'broken']);
  const inside = new Set(change.files.map(({ path }) => path));
  if (atlas) for (const { path } of present) for (const user of directUsers(atlas.graph, path)) if (!inside.has(user)) links.push([path, user, false]);
  const notes = new Map<number, number>();
  const named = signposts(city.layout);
  for (const { path } of present) {
    const { islands, parcels, parcelByPath } = city.layout;
    // Only one quarter of a folder carries its name, and the note belongs under the name.
    const island = named.get(islands[parcels[parcelByPath.get(path) ?? -1]?.island ?? -1]?.label ?? '\0');
    if (island !== undefined) notes.set(island, (notes.get(island) ?? 0) + 1);
  }
  const stops = (review?.stops ?? []).map(({ path }) => path);
  return draw(city, signals, review?.around ?? [], links, number(stops), new Map([...notes].map(([island, count]) => [island, `${count} changed`])), findings.filter(({ level }) => level === 'shape').map(({ path }) => path));
}

const number = (paths: readonly string[]): [string, string][] => paths.slice(0, PINS).map((path, i) => [path, String(i + 1)]);

/** Paths become buildings. Several files may share one, so the strongest signal wins and links inside it disappear. */
function draw(
  { layout }: City,
  signals: readonly (readonly [string, Signal])[],
  around: readonly string[],
  links: readonly (readonly [string, string, boolean])[],
  pins: readonly (readonly [string, string])[],
  notes: ReadonlyMap<number, string> = new Map(),
  doubts: readonly string[] = [],
): Emphasis {
  const parcel = (path: string) => layout.parcelByPath.get(path);
  const focus = new Map<number, Signal>();
  for (const [path, signal] of signals) {
    const at = parcel(path);
    if (at === undefined) continue;
    const known = focus.get(at);
    if (known === undefined || RANK[signal] > RANK[known]) focus.set(at, signal);
  }
  const lines = new Map<string, { from: number; to: number; alarm: boolean }>();
  for (const [a, b, alarm] of links) {
    const [from, to] = [parcel(a), parcel(b)];
    if (from === undefined || to === undefined || from === to) continue;
    const key = `${from}:${to}`;
    if (!lines.has(key) && lines.size >= MOST_LINKS) continue;
    lines.set(key, { from, to, alarm: alarm || (lines.get(key)?.alarm ?? false) });
  }
  const marks = new Map<number, string>();
  for (const [path, text] of pins) {
    const at = parcel(path);
    if (at !== undefined) marks.set(at, marks.has(at) ? `${marks.get(at)}, ${text}` : text);
  }
  return {
    focus,
    around: new Set(around.flatMap((path) => parcel(path) ?? []).filter((at) => !focus.has(at))),
    links: [...lines.values()],
    pins: [
      ...[...marks].map(([at, text]) => ({ parcel: at, text })),
      ...[...focus].flatMap(([at, signal]) => (signal === 'alarm' && !marks.has(at) ? [{ parcel: at, text: '!', tone: 'alarm' as const }] : [])).slice(0, PINS),
      ...[...new Set(doubts.flatMap((path) => parcel(path) ?? []))].flatMap((at) => (focus.has(at) || marks.has(at) ? [] : [{ parcel: at, text: '?', tone: 'doubt' as const }])).slice(0, PINS),
    ],
    notes,
  };
}
