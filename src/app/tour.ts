import type { AppState } from './state.ts';

/** An order in which files are worth reading: the review of a change, or the first walk through a project. */
export interface Tour {
  readonly kind: 'review' | 'guide';
  readonly paths: readonly string[];
}

export function tourOf({ city, review, guide }: Pick<AppState, 'city' | 'review' | 'guide'>): Tour | null {
  if (city?.snapshot.change && review) return { kind: 'review', paths: review.stops.map(({ path }) => path) };
  return guide && guide.length > 0 ? { kind: 'guide', paths: guide.map(({ path }) => path) } : null;
}

/** The next stop that was not visited: behind the current one first, then from the beginning. */
export function nextStop({ paths }: Tour, current: string | null, visited: ReadonlySet<string>): string | null {
  const at = current === null ? -1 : paths.indexOf(current);
  const left = (list: readonly string[]) => list.find((path) => path !== current && !visited.has(path));
  return left(paths.slice(at + 1)) ?? left(paths) ?? null;
}
