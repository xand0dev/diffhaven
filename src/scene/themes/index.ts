import { dawn } from './dawn/index.ts';
import type { CityTheme } from './types.ts';

/** Themes by id. `dawn` is the base; anything else must fall back to it. */
const THEMES: Readonly<Record<string, CityTheme>> = { [dawn.id]: dawn };

export const themeNamed = (id: string | null): CityTheme => (id && THEMES[id]) || dawn;
