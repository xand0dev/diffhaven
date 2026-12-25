import type { CityLayout, Island } from '../domain/types.ts';

/** Quarters whose people use the pier of an island. Those between narrow canals have none of their own. */
export const quartersAt = ({ islands }: CityLayout, pier: number): Island[] => islands.filter((island) => island.pier === pier);

/** Whether somebody who goes ashore at the pier of an island has arrived at a building. */
export const landsAt = ({ islands, parcels }: CityLayout, pier: number, parcel: number): boolean => islands[parcels[parcel]?.island ?? -1]?.pier === pier;

/** The quarter that carries the name of a folder: the largest of those that belong to it. */
export function signposts({ islands }: CityLayout): ReadonlyMap<string, number> {
  const largest = new Map<string, Island>();
  for (const island of islands) {
    const known = largest.get(island.label);
    if (!known || island.parcels.length > known.parcels.length) largest.set(island.label, island);
  }
  return new Map([...largest].map(([label, { index }]) => [label, index]));
}
