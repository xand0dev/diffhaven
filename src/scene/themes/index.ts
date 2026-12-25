import { blocks } from './blocks/index.ts';
import { harbour } from './harbour/index.ts';
import { sicily } from './sicily/index.ts';
import type { CityTheme } from './types.ts';

/** Themes by id. `harbour` is the base; anything else must fall back to it. */
const THEMES: Readonly<Record<string, CityTheme>> = { [harbour.id]: harbour, [blocks.id]: blocks, [sicily.id]: sicily };

export const themeNamed = (id: string | null): CityTheme => (id && THEMES[id]) || harbour;
