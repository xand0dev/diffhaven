import { blocks } from './blocks/index.ts';
import { harbour } from './harbour/index.ts';
import type { CityTheme } from './types.ts';

/** Looks by id. `harbour` is the base; anything else must fall back to it. */
const HERE = new Map<string, CityTheme>([harbour, blocks].map((theme) => [theme.id, theme]));

/** Looks that travel apart from the scene, so that the first picture does not wait for them. */
const APART: Readonly<Record<string, () => Promise<CityTheme>>> = {
  sicily: async () => (await import('./sicily/index.ts')).sicily,
};

/** Makes sure that a look is here. Rejects when it cannot be had. */
export async function bringTheme(id: string): Promise<void> {
  const bring = HERE.has(id) ? undefined : APART[id];
  if (bring) HERE.set(id, await bring());
}

export const themeNamed = (id: string): CityTheme => HERE.get(id) ?? harbour;
