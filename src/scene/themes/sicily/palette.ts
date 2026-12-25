import { Color } from 'three';

/** Colours of Sicily in the sun. Everything that is not light is named here; the light is in `hours.ts`. */
export const PALETTE = {
  /** The accent, and the only magenta: a bougainvillea in bloom. */
  bloom: '#E0116F',
  petal: '#F2348C',
  limewash: '#F6EFDF',
  cream: '#F3DFB6',
  ochre: '#F0B744',
  honey: '#F5C772',
  apricot: '#F2A25C',
  terracotta: '#DB7A4C',
  rose: '#F0A898',
  coral: '#E37456',
  sky: '#9ACBDC',
  sage: '#BFD09B',
  blush: '#F6C6BB',
  primrose: '#F7E39A',
  lilac: '#CDB8DA',
  mint: '#A9DCC3',
  chalk: '#FBF7EE',
  dove: '#B9B4AD',
  /** Plaster mixed with the ash of the volcano. */
  ash: '#7C7674',
  pumice: '#D8CFC2',
  /** Stone that feet have polished. */
  paving: '#F2E8D2',
  limestone: '#E4D2AE',
  sandstone: '#DDB477',
  lava: '#4B4A4D',
  tile: '#C6754A',
  tilePale: '#E2AE7E',
  tileBurnt: '#94492F',
  dome: '#C2452F',
  shutterGreen: '#2C6A4C',
  shutterBlue: '#2F72A4',
  shutterTeal: '#2A8086',
  shutterOlive: '#66733F',
  shutterWalnut: '#74492C',
  cobalt: '#1C49A0',
  majolica: '#F7F6F0',
  lemon: '#F6CF2B',
  orange: '#F08A24',
  leaf: '#4C7A2E',
  leafDark: '#24451F',
  olive: '#8B9763',
  iron: '#262B2C',
  wood: '#9C7450',
  bleached: '#CDB594',
  linen: '#F5F1E8',
  ink: '#22384A',
  sand: '#EFDDB4',
  weed: '#3F5A34',
  foam: '#FFFFFF',
} as const;

const linear = (name: keyof typeof PALETTE): Color => new Color(PALETTE[name]);

/** A palette entry as a linear GLSL literal. */
export function ink(name: keyof typeof PALETTE, gain = 1): string {
  const { r, g, b } = linear(name);
  return `vec3(${[r, g, b].map((channel) => (channel * gain).toFixed(5)).join(', ')})`;
}

/** A GLSL function that picks one of several colours with a number from 0 to 1. */
export function choice(name: string, colours: readonly (keyof typeof PALETTE)[]): string {
  return `vec3 ${name}(float pick) {
    const vec3 COLOURS[${colours.length}] = vec3[${colours.length}](${colours.map((colour) => ink(colour)).join(', ')});
    return COLOURS[int(clamp(pick, 0.0, 0.9999) * ${colours.length}.0)];
  }`;
}

/** The same for several families of equally many colours; `family` is an expression that tells which one. */
export function choices(name: string, family: string, families: readonly (readonly (keyof typeof PALETTE)[])[]): string {
  const [first = []] = families;
  const all = families.flat();
  return `vec3 ${name}(float pick) {
    const vec3 COLOURS[${all.length}] = vec3[${all.length}](${all.map((colour) => ink(colour)).join(', ')});
    return COLOURS[${family} * ${first.length} + int(clamp(pick, 0.0, 0.9999) * ${first.length}.0)];
  }`;
}
